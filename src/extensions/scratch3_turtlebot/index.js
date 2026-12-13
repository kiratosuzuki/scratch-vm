const ArgumentType = require('../../extension-support/argument-type');
const BlockType = require('../../extension-support/block-type');
const Cast = require('../../util/cast');
const log = require('../../util/log');
const formatMessage = require('format-message');

// 接続先を変えたい場合はここを編集
const UNITY_WS_URL = 'ws://localhost:8080';

class Scratch3TurtleBot {
    constructor(runtime) {
        this.runtime = runtime;

        this._ready = false;
        this._waiting = false;
        this._response = null;
        this.lastReply = '';
        this.lastQrrecod = '';
        this.lastImageColor = '';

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
        this.lastReply      = '';
        this.lastQrrecod    = '';
        this.lastImageColor = '';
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
        const COLOR_NAMES = ['赤', '青', '水', '紫', '緑', '黒', '黄'];
        this.wsCamera.onmessage = (e) => {
            if (e.data === 'none') {
                this.lastImageColor = '';
                this.lastQrrecod    = '';
            } else if (COLOR_NAMES.includes(e.data)) {
                this.lastImageColor = e.data;
                this.lastQrrecod    = '';
            } else {
                this.lastQrrecod    = e.data;
                this.lastImageColor = '';
            }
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
            colour: '#58ACFA',
            colourSecondary: '#2E9AFE',
            colourTertiary: '#0080FF',
            blocks: [
                // とりあえず枠組みのブロックを用意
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
                    opcode: 'subQrrecod',
                    blockType: BlockType.REPORTER,
                    text: 'QRコードの言葉'
                },
                {
                    opcode: 'subImageColor',
                    blockType: BlockType.REPORTER,
                    text: 'カメラの画像の枠内の色',
                    arguments: {}
                },
                {
                    opcode: 'subImageR',
                    blockType: BlockType.REPORTER,
                    text: 'redチャンネルの値',
                    arguments: {}
                },
                {
                    opcode: 'subImageG',
                    blockType: BlockType.REPORTER,
                    text: 'greenチャンネルの値',
                    arguments: {}
                },
                {
                    opcode: 'subImageB',
                    blockType: BlockType.REPORTER,
                    text: 'blueチャンネルの値',
                    arguments: {}
                },
                    {
                    opcode: 'setROSIP',
                    text: formatMessage({id: 'turtlebot.setROSIP', default: '[TURTLEBOT_NAME] に接続する(未実装)'}),
                    blockType: BlockType.COMMAND,
                    arguments: { TURTLEBOT_NAME: {type:ArgumentType.STRING, menu:'TURTLEBOT_NAME', defaultValue:"TurtleBot"}}
                    },
                    {
                    opcode: 'closeROSIP',
                    text: formatMessage({id: 'turtlebot.closeROSIP', default: '[TURTLEBOT_NAME] を切断する(未実装)'}),
                    blockType: BlockType.COMMAND,
                    arguments: { TURTLEBOT_NAME: {type:ArgumentType.STRING, menu:'TURTLEBOT_NAME', defaultValue:"TurtleBot"}}
                    },
                    {
                        opcode: 'stopMotion',
                        text: formatMessage({id: 'turtlebot.stopMotion', default: 'TurtleBotの動きを止める(未実装)'}),
                        blockType: BlockType.COMMAND,
                        arguments: {}
                    },  
                    {
                        opcode: 'pubLED',
                        text: formatMessage({id: 'turtlebot.pubLED', default: 'LEDを [TURTLEBOT_LED] にする(未実装)'}),
                        blockType: BlockType.COMMAND,
                        arguments: { TURTLEBOT_LED: {type:ArgumentType.STRING, menu:'TURTLEBOT_LED', defaultValue:"消灯"}}
                    },
                    {
                        opcode: 'pubSound',
                        text: formatMessage({id: 'turtlebot.pubSound', default: '[TURTLEBOT_SOUND] のブザー(未実装)'}),
                        blockType: BlockType.COMMAND,
                        arguments: { TURTLEBOT_SOUND: {type:ArgumentType.STRING, menu:'TURTLEBOT_SOUND', defaultValue:"スイッチON"}}
                    },
                    {
                        opcode: 'pubOdome_Initialize',
                        text: formatMessage({id: 'turtlebot.pubOdome_Initialize', default: 'TurtleBotの位置と角度の記録を初期化(未実装)'}),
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
                    opcode: 'subRobotPoseX',
                    blockType: BlockType.REPORTER,
                    text: 'TurtleBotのX座標(未実装)',
                    arguments: {}
                },
                {
                    opcode: 'subRobotPoseY',
                    blockType: BlockType.REPORTER,
                    text: 'TurtleBotのY座標(未実装)',
                    arguments: {}
                },
                {
                    opcode: 'subRobotAngle',
                    blockType: BlockType.REPORTER,
                    text: 'TurtleBotの角度(未実装)',
                    arguments: {}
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

            ],
            menus: {
                TURTLEBOT_NAME: ['TurtleBot', 'TurtleBot_1', 'TurtleBot_2', 'TurtleBot_3', 'TurtleBot_4', 'TurtleBot_5', 'TurtleBot_6', 'TurtleBot_7', 'TurtleBot_8', 'TurtleBot_9', 'TurtleBot_10', 'TurtleBot_11', 'TurtleBot_test'],
                TURTLEBOT_LED: ['消灯', '赤', '黄', '緑'],
                TURTLEBOT_SOUND: ['スイッチON', 'スイッチOFF', '充電中', 'ボタン', 'エラー', '休憩', '驚き'],
                TURTLEBOT_BUTTON: ['0', '1', '2']
            }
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

    subQrrecod() {
        return this.lastQrrecod || '';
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
        const value = Cast.toNumber(args.GO_STRAIGHT);
        return this._sendAndWait(`move:${value}`, util);
    }

    pubAngle(args, util) {
        const value = Cast.toNumber(args.TURTLEBOT_ANGLE);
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

    // ここから
    setROSIP(args, util) {
        // TODO: [TURTLEBOT_NAME] に接続する処理
    }

    closeROSIP(args, util) {
        // TODO: [TURTLEBOT_NAME] を切断する処理
    }

    stopMotion(args, util) {
        // TODO: TurtleBotの動きを止める処理
    }

    pubLED(args, util) {
        // TODO: LEDを [TURTLEBOT_LED] にする処理
    }

    pubOdome_Initialize(args, util) {
        // TODO: TurtleBotの位置と角度の記録を初期化する処理
    }

    pubSound(args, util) {
        // TODO: [TURTLEBOT_SOUND] のブザーを鳴らす処理
    }

    subRobotPoseX(args, util) {
        // TODO: TurtleBotのX座標を返す処理
    }

    subRobotPoseY(args, util) {
        // TODO: TurtleBotのY座標を返す処理
    }

    subRobotAngle(args, util) {
        // TODO: TurtleBotの角度を返す処理
    }

    subImageColor() {
        return this.lastImageColor || '';
    }

    subImageR() {
        if (!this.lastImageColor) return '';
        return ['赤', '紫', '黄'].includes(this.lastImageColor) ? 255 : 0;
    }

    subImageG() {
        if (!this.lastImageColor) return '';
        return ['緑', '黄', '水'].includes(this.lastImageColor) ? 255 : 0;
    }

    subImageB() {
        if (!this.lastImageColor) return '';
        return ['青', '水', '紫'].includes(this.lastImageColor) ? 255 : 0;
    }
    // ここまで

}

module.exports = Scratch3TurtleBot;
