const ArgumentType = require('../../extension-support/argument-type');
const BlockType = require('../../extension-support/block-type');
const Cast = require('../../util/cast');
const log = require('../../util/log');

class Scratch3NewBlocks {
    constructor(runtime) {
        this.runtime = runtime;

        // --- 内部状態 ---
        this._waiting = false;      // scan/talk のレスポンス待ち
        this._response = null;      // 応答メッセージ
        this.lastMessage = '';      // 最後に受信したメッセージ

        this.ws = null;
    }

    /** 内部状態初期化 */
    _resetState() {
        this._waiting = false;
        this._response = null;
        this.lastMessage = '';

        log.info("🔥 Scratch extension internal state has been reset.");
    }

    getInfo() {
        return {
            id: 'newblocks',
            name: 'For Unity',
            blocks: [
                {
                    opcode: 'connect',
                    blockType: BlockType.COMMAND,
                    text: 'connect [url] に接続',
                    arguments: {
                        url: { type: ArgumentType.STRING, defaultValue: "ws://localhost:8080/unity" }
                    }
                },
                {
                    opcode: 'sendMessage',
                    blockType: BlockType.COMMAND,
                    text: 'debug[msg] を送信',
                    arguments: {
                        msg: { type: ArgumentType.STRING, defaultValue: "Hello" }
                    }
                },
                {
                    opcode: 'getLastMessage',
                    blockType: BlockType.REPORTER,
                    text: '受信したメッセージ'
                },
                {
                    opcode: 'clearLastMessage',
                    blockType: BlockType.COMMAND,
                    text: '受信メッセージをクリア'
                },

                // --- 即時送信 ---
                {
                    opcode: 'sendMove',
                    blockType: BlockType.COMMAND,
                    text: '[VALUE] m前へ進む',
                    arguments: {
                        VALUE: { type: ArgumentType.NUMBER, defaultValue: 1 }
                    }
                },
                {
                    opcode: 'sendTurn',
                    blockType: BlockType.COMMAND,
                    text: '[VALUE] 度回転する',
                    arguments: {
                        VALUE: { type: ArgumentType.NUMBER, defaultValue: 90 }
                    }
                },

                // --- 応答待ちブロック ---
                {
                    opcode: 'sendScan',
                    blockType: BlockType.COMMAND,
                    text: '前方をスキャンする'
                },
                {
                    opcode: 'sendTalk',
                    blockType: BlockType.COMMAND,
                    text: '[MSG] としゃべる',
                    arguments: {
                        MSG: { type: ArgumentType.STRING, defaultValue: "hello" }
                    }
                },
                {
                    opcode: 'sendOpen',
                    blockType: BlockType.COMMAND,
                    text: 'アームを開く'
                },
                {
                    opcode: 'sendClose',
                    blockType: BlockType.COMMAND,
                    text: 'アームを閉じる'
                },                
                {
                    opcode: 'sendUp',
                    blockType: BlockType.COMMAND,
                    text: 'アームを上げる'
                },
                {
                    opcode: 'sendDown',
                    blockType: BlockType.COMMAND,
                    text: 'アームを下げる'
                },                
            ]
        };
    }

    writeLog(args) {
        const text = Cast.toString(args.TEXT);
        log.log(text);
    }

    /** 接続処理（内部状態リセット + 1秒待機つき） */
    async connect(args) {
        const url = Cast.toString(args.url);

        log.info(`🔌 Connecting to: ${url}`);

        // 内部状態リセット
        this._resetState();

        // 既存の WebSocket があれば閉じる
        if (this.ws) {
            try { this.ws.close(); } catch (e) {}
        }

        // 新しい WebSocket
        this.ws = new window.WebSocket(url);

        this.ws.onopen = () => log.info('🟢 WebSocket 接続成功');

        this.ws.onerror = (err) => log.error('🔴 WebSocketエラー:', err);

        this.ws.onclose = () => log.warn('🟡 WebSocketが閉じられました');

        // --- メッセージ受信 ---
        this.ws.onmessage = (e) => {
            const msg = e.data;
            this.lastMessage = msg;
            log.info('📩 受信: ' + msg);

            if (this._waiting) {
                this._response = msg;  // 応答を保存
            }
        };

        // --- 接続後 1 秒待つ ---
        log.info("⏳ Waiting 1 sec for stable connection...");
        await new Promise(res => setTimeout(res, 1000));
        log.info("✅ Ready after 1 sec wait.");
    }

    sendMessage({ msg }) {
        if (this.ws && this.ws.readyState === window.WebSocket.OPEN) {
            this.ws.send(msg);
            log.info('送信: ' + msg);
        } else {
            log.warn('WebSocketが未接続です');
        }
    }

    getLastMessage() {
        return this.lastMessage || '';
    }

    clearLastMessage() {
        this.lastMessage = '';
    }

    // --- 即時送信 ----------
    sendMove(args) {
        const value = Cast.toNumber(args.VALUE);
        this._sendNow(`move:${value}`);
    }

    sendTurn(args) {
        const value = Cast.toNumber(args.VALUE);
        this._sendNow(`turn:${value}`);
    }

    _sendNow(message) {
        if (this.ws && this.ws.readyState === window.WebSocket.OPEN) {
            this.ws.send(message);
            log.info(`送信: ${message}`);
        } else {
            log.warn('WebSocketが未接続です');
        }
    }

    // --- 共通：送信して応答を待つ ----------
    _sendAndWait(message, util) {

        // 初回呼び出し
        if (!this._waiting) {
            this._waiting = true;
            this._response = null;

            if (this.ws && this.ws.readyState === window.WebSocket.OPEN) {
                this.ws.send(message);
                log.info(`送信: ${message}`);
            } else {
                log.warn('WebSocketが未接続です');
                this._waiting = false;
                return;
            }
        }

        // まだ応答が来ていない → 再開待ち
        if (this._response === null) {
            return util.yield();
        }

        // 応答が来た → 終了
        this.lastMessage = this._response;

        this._waiting = false;
        this._response = null;
    }

    sendScan(args, util) {
        return this._sendAndWait("scan", util);
    }

    sendTalk(args, util) {
        const msg = Cast.toString(args.MSG);
        return this._sendAndWait(`talk:${msg}`, util);
    }
    // --- アーム操作（即時送信） ----------
　　sendOpen() {
    　　this._sendNow("open");
　　}

　　sendClose() {
    　　this._sendNow("close");
　　}

　　sendUp() {
    　　this._sendNow("up");
　　}

　　sendDown() {
    　　this._sendNow("down");
　　}

}

module.exports = Scratch3NewBlocks;

