const ArgumentType = require('../../extension-support/argument-type');
const BlockType = require('../../extension-support/block-type');
const Cast = require('../../util/cast');
const log = require('../../util/log');

// 接続先を変えたい場合はここを編集
const UNITY_WS_URL = 'ws://localhost:8080';

class Scratch3NewBlocks {
    constructor(runtime) {
        this.runtime = runtime;

        this._ready = false;
        this._waiting = false;
        this._response = null;
        this.lastReply = '';
        this.lastCamera = '';

        // 速度・移動量は Unity の /unity/odom から受け取った実測値を使う
        this.odom = Scratch3NewBlocks._emptyOdom();

        this.wsOrder    = null;
        this.wsResponse = null;
        this.wsReply    = null;
        this.wsCamera   = null;
        this.wsOdom     = null;

        this.runtime.on('PROJECT_START', () => this._autoConnect());
    }

    _resetState() {
        this._ready   = false;
        this._waiting = false;
        this._response = null;
        this.lastReply  = '';
        this.lastCamera = '';
        this.odom = Scratch3NewBlocks._emptyOdom();
    }

    static _emptyOdom() {
        return {
            move_speed: 0,
            turn_speed: 0,
            left_wheel_speed: 0,
            right_wheel_speed: 0,
            total_distance: 0,
            total_angle: 0,
            left_wheel_rotation: 0,
            right_wheel_rotation: 0
        };
    }

    // 表示用に小数第1位で丸める
    _odomValue(key) {
        return Math.round((this.odom[key] || 0) * 10) / 10;
    }

    async _autoConnect() {
        this._resetState();

        [this.wsOrder, this.wsResponse, this.wsReply, this.wsCamera, this.wsOdom].forEach(ws => {
            if (ws) try { ws.close(); } catch (e) {}
        });

        log.info(`🔌 Auto-connecting to: ${UNITY_WS_URL}`);

        this.wsOrder    = new window.WebSocket(`${UNITY_WS_URL}/unity/order`);
        this.wsResponse = new window.WebSocket(`${UNITY_WS_URL}/unity/response`);
        this.wsReply    = new window.WebSocket(`${UNITY_WS_URL}/unity/reply`);
        this.wsCamera   = new window.WebSocket(`${UNITY_WS_URL}/unity/camera`);
        this.wsOdom     = new window.WebSocket(`${UNITY_WS_URL}/unity/odom`);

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
            this.lastReply = e.data === 'none' ? '' : e.data;
            log.info('📩 reply 受信: ' + e.data);
        };

        this.wsCamera.onopen  = () => log.info('🟢 camera 接続成功');
        this.wsCamera.onerror = (e) => log.error('🔴 camera エラー:', e);
        this.wsCamera.onclose = () => log.warn('🟡 camera 切断');
        this.wsCamera.onmessage = (e) => {
            this.lastCamera = e.data;
        };

        this.wsOdom.onopen  = () => log.info('🟢 odom 接続成功');
        this.wsOdom.onerror = (e) => log.error('🔴 odom エラー:', e);
        this.wsOdom.onclose = () => log.warn('🟡 odom 切断');
        this.wsOdom.onmessage = (e) => {
            try {
                this.odom = JSON.parse(e.data);
            } catch (err) {
                log.warn('odom の解析に失敗: ' + e.data);
            }
        };

        log.info('⏳ Waiting 1 sec for stable connection...');
        await new Promise(res => setTimeout(res, 1000));
        this._ready = true;
        log.info('✅ Ready. Blocks are now unlocked.');
    }

    getInfo() {
        return {
            id: 'newblocks',
            name: 'For Unity',
            blocks: [
                // ── 直線移動 ──
                '---',
                {
                    opcode: 'sendMove',
                    blockType: BlockType.COMMAND,
                    text: '[VALUE] cm前へ進む',
                    arguments: {
                        VALUE: { type: ArgumentType.NUMBER, defaultValue: 10 }
                    }
                },
                {
                    opcode: 'sendMoveVT',
                    blockType: BlockType.COMMAND,
                    text: '速度 [SPEED] cm/sで [TIME] 秒前に進む',
                    arguments: {
                        SPEED: { type: ArgumentType.NUMBER, defaultValue: 50 },
                        TIME:  { type: ArgumentType.NUMBER, defaultValue: 1 }
                    }
                },
                {
                    opcode: 'setMoveSpeed',
                    blockType: BlockType.COMMAND,
                    text: '速度を [SPEED] cm/sにする',
                    arguments: {
                        SPEED: { type: ArgumentType.NUMBER, defaultValue: 50 }
                    }
                },
                {
                    opcode: 'changeMoveSpeed',
                    blockType: BlockType.COMMAND,
                    text: '速度を [DELTA] cm/sずつ変える',
                    arguments: {
                        DELTA: { type: ArgumentType.NUMBER, defaultValue: 5 }
                    }
                },
                {
                    opcode: 'subMoveSpeed',
                    blockType: BlockType.REPORTER,
                    text: '現在の速度（cm/s）',
                    arguments: {}
                },
                {
                    opcode: 'subTotalDistance',
                    blockType: BlockType.REPORTER,
                    text: '前に進んだ距離の合計（cm）',
                    arguments: {}
                },
                {
                    opcode: 'clearDistance',
                    blockType: BlockType.COMMAND,
                    text: '前進距離を0にする',
                    arguments: {}
                },

                // ── 回転 ──
                '---',
                {
                    opcode: 'sendTurn',
                    blockType: BlockType.COMMAND,
                    text: '[VALUE] 度回転する',
                    arguments: {
                        VALUE: { type: ArgumentType.NUMBER, defaultValue: 90 }
                    }
                },
                {
                    opcode: 'sendTurnVT',
                    blockType: BlockType.COMMAND,
                    text: '角速度 [SPEED] deg/sで [TIME] 秒回転する',
                    arguments: {
                        SPEED: { type: ArgumentType.NUMBER, defaultValue: 50 },
                        TIME:  { type: ArgumentType.NUMBER, defaultValue: 1 }
                    }
                },
                {
                    opcode: 'setTurnSpeed',
                    blockType: BlockType.COMMAND,
                    text: '角速度を [SPEED] deg/sにする',
                    arguments: {
                        SPEED: { type: ArgumentType.NUMBER, defaultValue: 50 }
                    }
                },
                {
                    opcode: 'changeTurnSpeed',
                    blockType: BlockType.COMMAND,
                    text: '角速度を [DELTA] deg/sずつ変える',
                    arguments: {
                        DELTA: { type: ArgumentType.NUMBER, defaultValue: 5 }
                    }
                },
                {
                    opcode: 'subTurnSpeed',
                    blockType: BlockType.REPORTER,
                    text: '現在の角速度（deg/s）',
                    arguments: {}
                },
                {
                    opcode: 'subTotalAngle',
                    blockType: BlockType.REPORTER,
                    text: '回転した角度の合計（deg）',
                    arguments: {}
                },
                {
                    opcode: 'clearAngle',
                    blockType: BlockType.COMMAND,
                    text: '合計角度を0にする',
                    arguments: {}
                },

                // ── 車輪 ──
                '---',
                {
                    opcode: 'sendWheelRotation',
                    blockType: BlockType.COMMAND,
                    text: '左車輪を [LEFT] 回転、右車輪を [RIGHT] 回転させる',
                    arguments: {
                        LEFT:  { type: ArgumentType.NUMBER, defaultValue: 0 },
                        RIGHT: { type: ArgumentType.NUMBER, defaultValue: 0 }
                    }
                },
                {
                    opcode: 'sendWheelVT',
                    blockType: BlockType.COMMAND,
                    text: '左車輪 [LEFT] cm/s、右車輪 [RIGHT] cm/sで [TIME] 秒回す',
                    arguments: {
                        LEFT:  { type: ArgumentType.NUMBER, defaultValue: 50 },
                        RIGHT: { type: ArgumentType.NUMBER, defaultValue: 50 },
                        TIME:  { type: ArgumentType.NUMBER, defaultValue: 1 }
                    }
                },
                {
                    opcode: 'setWheelSpeed',
                    blockType: BlockType.COMMAND,
                    text: '左車輪を [LEFT] cm/s、右車輪を [RIGHT] cm/sにする',
                    arguments: {
                        LEFT:  { type: ArgumentType.NUMBER, defaultValue: 50 },
                        RIGHT: { type: ArgumentType.NUMBER, defaultValue: 50 }
                    }
                },
                {
                    opcode: 'changeWheelSpeed',
                    blockType: BlockType.COMMAND,
                    text: '左車輪を [LEFT] cm/sずつ、右車輪を [RIGHT] cm/sずつ変える',
                    arguments: {
                        LEFT:  { type: ArgumentType.NUMBER, defaultValue: 5 },
                        RIGHT: { type: ArgumentType.NUMBER, defaultValue: 5 }
                    }
                },
                {
                    opcode: 'subLeftWheelSpeed',
                    blockType: BlockType.REPORTER,
                    text: '左車輪の速度（cm/s）',
                    arguments: {}
                },
                {
                    opcode: 'subRightWheelSpeed',
                    blockType: BlockType.REPORTER,
                    text: '右車輪の速度（cm/s）',
                    arguments: {}
                },
                {
                    opcode: 'subLeftWheelRotation',
                    blockType: BlockType.REPORTER,
                    text: '左車輪の回転数',
                    arguments: {}
                },
                {
                    opcode: 'subRightWheelRotation',
                    blockType: BlockType.REPORTER,
                    text: '右車輪の回転数',
                    arguments: {}
                },
                {
                    opcode: 'clearWheelRotation',
                    blockType: BlockType.COMMAND,
                    text: '左右車輪の回転数を0にする',
                    arguments: {}
                },

                // ── アーム ──
                '---',
                {
                    opcode: 'sendJoint',
                    blockType: BlockType.COMMAND,
                    text: '関節 [JOINT] を [ANGLE] 度にする',
                    arguments: {
                        JOINT: { type: ArgumentType.STRING, menu: 'ARM_JOINT', defaultValue: 'arm_flex_joint' },
                        ANGLE: { type: ArgumentType.NUMBER, defaultValue: 0 }
                    }
                },
                {
                    opcode: 'jointSpec',
                    blockType: BlockType.REPORTER,
                    text: '関節 [JOINT] を [ANGLE] 度',
                    arguments: {
                        JOINT: { type: ArgumentType.STRING, menu: 'ARM_JOINT', defaultValue: 'arm_flex_joint' },
                        ANGLE: { type: ArgumentType.NUMBER, defaultValue: 0 }
                    }
                },
                {
                    opcode: 'sendJointMulti',
                    blockType: BlockType.COMMAND,
                    text: '[SPECS] を同時に動かす（関節）',
                    arguments: {
                        SPECS: { type: ArgumentType.STRING, defaultValue: ' ' }
                    }
                },
                {
                    opcode: 'sendGripper',
                    blockType: BlockType.COMMAND,
                    text: 'グリッパを [STATE] ',
                    arguments: {
                        STATE: { type: ArgumentType.STRING, menu: 'GRIPPER_STATE', defaultValue: 'open' }
                    }
                },
                {
                    opcode: 'sendArmLift',
                    blockType: BlockType.COMMAND,
                    text: 'アームを [DIRECTION] ',
                    arguments: {
                        DIRECTION: { type: ArgumentType.STRING, menu: 'ARM_DIRECTION', defaultValue: 'up' }
                    }
                },
                {
                    opcode: 'sendArmHeight',
                    blockType: BlockType.COMMAND,
                    text: 'アームの高さを [HEIGHT] cmにする（0〜80）',
                    arguments: {
                        HEIGHT: { type: ArgumentType.NUMBER, defaultValue: 0 }
                    }
                },

                // ── その他 ──
                '---',
                {
                    opcode: 'sendTalk',
                    blockType: BlockType.COMMAND,
                    text: '[MSG] としゃべる',
                    arguments: {
                        MSG: { type: ArgumentType.STRING, defaultValue: 'hello' }
                    }
                },
                {
                    opcode: 'subReply',
                    blockType: BlockType.REPORTER,
                    text: '相手の発言',
                    arguments: {}
                },
                {
                    opcode: 'getCamera',
                    blockType: BlockType.REPORTER,
                    text: 'カメラの値'
                },
            ],
            menus: {
                ARM_JOINT: [
                    { text: 'arm_flex（肩）【-150 ～ 0】',         value: 'arm_flex_joint'   },
                    { text: 'arm_roll（腕のひねり）【-20 ～ 160 】', value: 'arm_roll_joint'   },
                    { text: 'wrist_flex（手首の曲げ）【-220 ～ 120】', value: 'wrist_flex_joint' },
                    { text: 'wrist_roll（手首のひねり）【-210 ～ 110】', value: 'wrist_roll_joint' }
                ],
                GRIPPER_STATE: [
                    { text: '開く',   value: 'open'  },
                    { text: '閉じる', value: 'close' }
                ],
                ARM_DIRECTION: [
                    { text: '上げる', value: 'up'   },
                    { text: '下げる', value: 'down' }
                ]
            }
        };
    }

    // /unity/order に送信して /unity/response を待つ
    _sendAndWait(message, util) {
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

    // ── 直線移動 ──
    sendMove(args, util) {
        const value = Cast.toNumber(args.VALUE);
        return this._sendAndWait(`move:${value}`, util);
    }

    sendMoveVT(args, util) {
        const speed = Cast.toNumber(args.SPEED);
        const time  = Cast.toNumber(args.TIME);
        return this._sendAndWait(`move_vt:${speed}:${time}`, util);
    }

    setMoveSpeed(args, util) {
        const speed = Cast.toNumber(args.SPEED);
        return this._sendAndWait(`set_move_speed:${speed}`, util);
    }

    changeMoveSpeed(args, util) {
        const delta = Cast.toNumber(args.DELTA);
        return this._sendAndWait(`change_move_speed:${delta}`, util);
    }

    subMoveSpeed()     { return this._odomValue('move_speed'); }
    subTotalDistance() { return this._odomValue('total_distance'); }
    clearDistance(args, util) { return this._sendAndWait('clear_distance', util); }

    // ── 回転 ──
    sendTurn(args, util) {
        const value = Cast.toNumber(args.VALUE);
        return this._sendAndWait(`turn:${value}`, util);
    }

    sendTurnVT(args, util) {
        const speed = Cast.toNumber(args.SPEED);
        const time  = Cast.toNumber(args.TIME);
        return this._sendAndWait(`turn_vt:${speed}:${time}`, util);
    }

    setTurnSpeed(args, util) {
        const speed = Cast.toNumber(args.SPEED);
        return this._sendAndWait(`set_turn_speed:${speed}`, util);
    }

    changeTurnSpeed(args, util) {
        const delta = Cast.toNumber(args.DELTA);
        return this._sendAndWait(`change_turn_speed:${delta}`, util);
    }

    subTurnSpeed()  { return this._odomValue('turn_speed'); }
    subTotalAngle() { return this._odomValue('total_angle'); }
    clearAngle(args, util) { return this._sendAndWait('clear_angle', util); }

    // ── 車輪 ──
    sendWheelRotation(args, util) {
        const left  = Cast.toNumber(args.LEFT);
        const right = Cast.toNumber(args.RIGHT);
        return this._sendAndWait(`wheel_rotation:${left}:${right}`, util);
    }

    setWheelSpeed(args, util) {
        const left  = Cast.toNumber(args.LEFT);
        const right = Cast.toNumber(args.RIGHT);
        return this._sendAndWait(`set_wheel:${left}:${right}`, util);
    }

    sendWheelVT(args, util) {
        const left  = Cast.toNumber(args.LEFT);
        const right = Cast.toNumber(args.RIGHT);
        const time  = Cast.toNumber(args.TIME);
        return this._sendAndWait(`wheel_vt:${left}:${right}:${time}`, util);
    }

    changeWheelSpeed(args, util) {
        const left  = Cast.toNumber(args.LEFT);
        const right = Cast.toNumber(args.RIGHT);
        return this._sendAndWait(`change_wheel:${left}:${right}`, util);
    }

    subLeftWheelSpeed()     { return this._odomValue('left_wheel_speed'); }
    subRightWheelSpeed()    { return this._odomValue('right_wheel_speed'); }
    subLeftWheelRotation()  { return this._odomValue('left_wheel_rotation'); }
    subRightWheelRotation() { return this._odomValue('right_wheel_rotation'); }
    clearWheelRotation(args, util) { return this._sendAndWait('clear_wheel_rotation', util); }

    // ── アーム ──
    jointSpec(args) {
        const joint = Cast.toString(args.JOINT);
        const angle = Cast.toNumber(args.ANGLE);
        return `${joint}:${angle}|`;
    }

    sendJointMulti(args, util) {
        const specs = Cast.toString(args.SPECS)
            .split('|')
            .filter(v => v.includes(':'));
        if (specs.length === 0) return;
        return this._sendAndWait(`joint_multi:${specs.join('|')}`, util);
    }

    sendJoint(args, util) {
        const joint = Cast.toString(args.JOINT);
        const angle = Cast.toNumber(args.ANGLE);
        return this._sendAndWait(`joint:${joint}:${angle}`, util);
    }

    sendGripper(args, util) {
        const state = Cast.toString(args.STATE);
        return this._sendAndWait(`gripper:${state}`, util);
    }

    sendArmLift(args, util) {
        const dir = Cast.toString(args.DIRECTION);
        return this._sendAndWait(`arm_lift:${dir}`, util);
    }

    sendArmHeight(args, util) {
        const height = Cast.toNumber(args.HEIGHT);
        return this._sendAndWait(`arm_height:${height}`, util);
    }

    // ── その他 ──
    sendTalk(args, util) {
        const msg = Cast.toString(args.MSG);
        return this._sendAndWait(`talk:${msg}`, util);
    }

    subReply()  { return this.lastReply || ''; }
    getCamera() { return this.lastCamera || ''; }
}

module.exports = Scratch3NewBlocks;
