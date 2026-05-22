const ArgumentType = require('../../extension-support/argument-type');
const BlockType = require('../../extension-support/block-type');
const Cast = require('../../util/cast');
const log = require('../../util/log');

// 接続先を変えたい場合はここを編集
const UNITY_WS_URL = 'ws://localhost:8080';

class Scratch3TurtleBot {
    constructor(runtime) {
        this.runtime = runtime;

        this._ready = false;
        this._waiting = false;
        this._response = null;
        this.lastReply = '';
        this.lastCamera = '';

        this.wsOrder    = null;
        this.wsResponse = null;
        this.wsReply    = null;
        this.wsCamera   = null;

        // 緑の旗が押されたときに自動接続
        this.runtime.on('PROJECT_START', () => this._autoConnect());
    }

    _resetState() {
        this._ready   = false;
        this._waiting = false;
        this._response = null;
        this.lastReply  = '';
        this.lastCamera = '';
    }

    async _autoConnect() {
        this._resetState();

        [this.wsOrder, this.wsResponse, this.wsReply, this.wsCamera].forEach(ws => {
            if (ws) try { ws.close(); } catch (e) {}
        });

        log.info(`🔌 Auto-connecting to: ${UNITY_WS_URL}`);

        this.wsOrder    = new window.WebSocket(`${UNITY_WS_URL}/unity/order`);
        this.wsResponse = new window.WebSocket(`${UNITY_WS_URL}/unity/response`);
        this.wsReply    = new window.WebSocket(`${UNITY_WS_URL}/unity/reply`);
        this.wsCamera   = new window.WebSocket(`${UNITY_WS_URL}/unity/camera`);

        this.wsOrder.onopen  = () => log.info('🟢 order 接続成功');
        this.wsOrder.onerror = (e) => log.error('🔴 order エラー:', e);
        this.wsOrder.onclose = () => log.warn('🟡 order 切断');

        this.wsResponse.onopen  = () => log.info('🟢 response 接続成功');
        this.wsResponse.onerror = (e) => log.error('🔴 response エラー:', e);
        this.wsResponse.onclose = () => log.warn('🟡 response 切断');
        this.wsResponse.onmessage = (e) => {
            log.info('📩 response 受信: ' + e.data);
            if (this._waiting) {
                this._response = e.data;
            }
        };

        this.wsReply.onopen  = () => log.info('🟢 reply 接続成功');
        this.wsReply.onerror = (e) => log.error('🔴 reply エラー:', e);
        this.wsReply.onclose = () => log.warn('🟡 reply 切断');
        this.wsReply.onmessage = (e) => {
            this.lastReply = e.data;
            log.info('📩 reply 受信: ' + e.data);
        };

        this.wsCamera.onopen  = () => log.info('🟢 camera 接続成功');
        this.wsCamera.onerror = (e) => log.error('🔴 camera エラー:', e);
        this.wsCamera.onclose = () => log.warn('🟡 camera 切断');
        this.wsCamera.onmessage = (e) => {
            this.lastCamera = e.data;
        };

        // 接続確立を待ってから指示ブロックを解放
        log.info('⏳ Waiting 1 sec for stable connection...');
        await new Promise(res => setTimeout(res, 1000));
        this._ready = true;
        log.info('✅ Ready. Blocks are now unlocked.');
    }

    getInfo() {
        return {
            id: 'turtlebot',
            name: formatMessage({
                id: 'turtlebot.categoryName',
                default: 'TurtleBot'
            }),
            showStatusButton: true,
            menuIconURI: iconURI,
            blockIconURI: iconURI,
            colour: '#58ACFA',
            colourSecondary: '#2E9AFE',
            colourTertiary: '#0080FF',
            blocks: [
                // とりあえず枠組みのブロックを用意
                    {
                    opcode: 'setROSIP',
                    text: formatMessage({id: 'turtlebot.setROSIP', default: '[TURTLEBOT_NAME] に接続する'}),
                    blockType: BlockType.COMMAND,
                    arguments: { TURTLEBOT_NAME: {type:ArgumentType.STRING, menu:'TURTLEBOT_NAME', defaultValue:"TurtleBot"}}
                    },
                    {
                    opcode: 'closeROSIP',
                    text: formatMessage({id: 'turtlebot.closeROSIP', default: '[TURTLEBOT_NAME] を切断する'}),
                    blockType: BlockType.COMMAND,
                    arguments: { TURTLEBOT_NAME: {type:ArgumentType.STRING, menu:'TURTLEBOT_NAME', defaultValue:"TurtleBot"}}
                    },
                    {
                        opcode: 'stopMotion',
                        text: formatMessage({id: 'turtlebot.stopMotion', default: 'TurtleBotの動きを止める'}),
                        blockType: BlockType.COMMAND,
                        arguments: {}
                    },  
                    {
                        opcode: 'pushButton',
                        text: formatMessage({id: 'turtlebot.pushButton', default: '[TURTLEBOT_BUTTON] のボタンが押された時'}),
                        blockType: BlockType.HAT,
                        arguments: { TURTLEBOT_BUTTON: {type:ArgumentType.STRING, menu:'TURTLEBOT_BUTTON', defaultValue:"0"}}
                    },
                    {
                        opcode: 'pubLED',
                        text: formatMessage({id: 'turtlebot.pubLED', default: 'LEDを [TURTLEBOT_LED] にする'}),
                        blockType: BlockType.COMMAND,
                        arguments: { TURTLEBOT_LED: {type:ArgumentType.STRING, menu:'TURTLEBOT_LED', defaultValue:"消灯"}}
                    },      
                    {
                        opcode: 'pubOdome_Initialize',
                        text: formatMessage({id: 'turtlebot.pubOdome_Initialize', default: 'TurtleBotの位置と角度の記録を初期化'}),
                        blockType: BlockType.COMMAND,
                        arguments: {}
                    },                                
                // {
                //     opcode: 'sendMessage',
                //     blockType: BlockType.COMMAND,
                //     text: 'debug [msg] を送信',
                //     arguments: {
                //         msg: { type: ArgumentType.STRING, defaultValue: 'Hello' }
                //     }
                // },
                // {
                //     opcode: 'getLastMessage',
                //     blockType: BlockType.REPORTER,
                //     text: '受信したメッセージ'
                // },
                // {
                //     opcode: 'clearLastMessage',
                //     blockType: BlockType.COMMAND,
                //     text: '受信メッセージをクリア'
                // },
                // --- /unity/order 送信 + /unity/response 待機 ---
                {
                    opcode: 'pubGo_straight',
                    blockType: BlockType.COMMAND,
                    text: '[GO_STRAIGHT] cm進む',
                    arguments: {
                        GO_STRAIGHT: { type: ArgumentType.NUMBER, defaultValue:15}
                    }
                },
                {
                    opcode: 'pubAngle',
                    blockType: BlockType.COMMAND,
                    text: '[TURTLEBOT_ANGLE] に角度を指定',
                    arguments: {
                        TURTLEBOT_ANGLE: { type: ArgumentType.NUMBER, defaultValue: 90 }
                    }
                },
                {
                    opcode: 'pubSpeech',
                    blockType: BlockType.COMMAND,
                    text: '[WORD] と発話する',
                    arguments: {
                        WORD: { type: ArgumentType.STRING, defaultValue: 'こんにちわ' }
                    }
                },
                {
                    opcode: 'getCamera',
                    blockType: BlockType.REPORTER,
                    text: 'QRコードの言葉'
                },
                // --- /unity/order 即時送信 ---
                // {
                //     opcode: 'sendOpen',
                //     blockType: BlockType.COMMAND,
                //     text: 'アームを開く'
                // },
                // {
                //     opcode: 'sendClose',
                //     blockType: BlockType.COMMAND,
                //     text: 'アームを閉じる'
                // },
                // {
                //     opcode: 'sendUp',
                //     blockType: BlockType.COMMAND,
                //     text: 'アームを上げる'
                // },
                // {
                //     opcode: 'sendDown',
                //     blockType: BlockType.COMMAND,
                //     text: 'アームを下げる'
                // }

            ]
        };
    }

    // sendMessage({ msg }, util) {
    //     if (!this._ready) return util.yield();
    //     if (this.wsOrder && this.wsOrder.readyState === window.WebSocket.OPEN) {
    //         this.wsOrder.send(msg);
    //         log.info('debug送信: ' + msg);
    //     } else {
    //         log.warn('WebSocketが未接続です');
    //     }
    // }

    // getLastMessage() {
    //     return this.lastReply || '';
    // }

    // clearLastMessage() {
    //     this.lastReply = '';
    // }

    getCamera() {
        return this.lastCamera || '';
    }

    // /unity/order に送信して /unity/response を待つ
    _sendAndWait(message, util) {
        // _ready になるまで全ブロック待機
        if (!this._ready) {
            return util.yield();
        }

        if (!this._waiting) {
            this._waiting = true;
            this._response = null;

            if (this.wsOrder && this.wsOrder.readyState === window.WebSocket.OPEN) {
                this.wsOrder.send(message);
                log.info(`送信: ${message}`);
            } else {
                log.warn('WebSocketが未接続です');
                this._waiting = false;
                return;
            }
        }

        if (this._response === null) {
            return util.yield();
        }

        this._waiting = false;
        this._response = null;
    }

    pubGo_straight(args, util) {
        const value = Cast.toNumber(args.VALUE);
        return this._sendAndWait(`move:${value}`, util);
    }

    pubAngle(args, util) {
        const value = Cast.toNumber(args.VALUE);
        return this._sendAndWait(`turn:${value}`, util);
    }

    pubSpeech(args, util) {
        const msg = Cast.toString(args.WORD);
        return this._sendAndWait(`talk:${msg}`, util);
    }

    // /unity/order に即時送信（_ready 待機あり）
    // _sendNow(message, util) {
    //     if (!this._ready) return util.yield();
    //     if (this.wsOrder && this.wsOrder.readyState === window.WebSocket.OPEN) {
    //         this.wsOrder.send(message);
    //         log.info(`送信: ${message}`);
    //     } else {
    //         log.warn('WebSocketが未接続です');
    //     }
    // }

    // sendOpen(args, util) {
    //     return this._sendNow('open', util);
    // }

    // sendClose(args, util) {
    //     return this._sendNow('close', util);
    // }

    // sendUp(args, util) {
    //     return this._sendNow('up', util);
    // }

    // sendDown(args, util) {
    //     return this._sendNow('down', util);
    // }

    setROSIP(args, util) {
        pass;
    }
    closeROSIP(args, util) {
        pass;
    }
    stopMotion(args, util) {
        pass;
    }
    setROSIP(args, util) {
        pass;
    }
    setROSIP(args, util) {
        pass;
    }
    setROSIP(args, util) {
        pass;
    }
    setROSIP(args, util) {
        pass;
    }
}

module.exports = Scratch3TurtleBot;
