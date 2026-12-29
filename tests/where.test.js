'use strict';
/* where.js：從紀錄文字讀約在哪裡（版本 740）。地址、公司都是假的。 */
const test = require('node:test');
const assert = require('node:assert/strict');
const Where = require('../assets/js/where.js');
const p = (t) => { const x = Where.read(t); return x && x.place; };

test('門牌', () => {
  assert.deepEqual(Where.read('老闆說可以，下週三訪場（在倉庫三重測試北街100巷5號）'), { place: '新北市三重區測試北街100巷5號', city: '新北市', district: '三重區', say: '在倉庫三重測試北街100巷5號' });
  assert.equal(p('約週五下午2點到五股區測試路二段10號2樓碰面'), '新北市五股區測試路二段10號2樓');
  assert.equal(p('約在台北市中山區測試路5號見面'), '臺北市中山區測試路5號');
  assert.equal(p('約在中正北路100號碰面'), '中正北路100號', '中正北路不是中正區');
  assert.equal(p('週四拜訪，地址：新竹縣湖口鄉測試路8號'), '新竹縣湖口鄉測試路8號');
});
test('店、捷運站', () => {
  assert.deepEqual(Where.read('約下周五上午10點到測試潭捷運站(新店)1樓的路易莎咖啡廳碰面認識'), { place: '測試潭捷運站(新店)1樓的路易莎咖啡廳', city: '新北市', district: '新店區', say: '約下周五上午10點到測試潭捷運站(新店)1樓的路易莎…' });
  assert.equal(p('明天下午約在星巴克新莊測試門市談'), '星巴克新莊測試門市');
});
test('直接寫店名、只寫哪一區', () => {
  assert.equal(p('約訪成功，先約明天下午4點半在星巴克-五股假日門市'), '星巴克-五股假日門市');
  assert.equal(p('約週四到路易莎新店測試門市碰面'), '路易莎新店測試門市');
  assert.equal(p('跟她約路易莎測試門市，11點半到'), '路易莎測試門市');
  assert.deepEqual(Where.read('約週四上午11點到土城，認識聊聊'), { place: '新北市土城區', city: '新北市', district: '土城區', area: true, say: '約週四上午11點到土城' });
  assert.equal(p('約週四上午11點到土城，認識聊聊，那邊是廠房(新北市土城區測試路22號)'), '新北市土城區測試路22號');
});
test('不是見面的地方就不讀', () => {
  ['約下週三到公司洽談', '約下週二拜訪，太太(保證人)的房子，地址:樹林區測試街10號', '約週五碰面，上次在新莊測試路5號', '約在咖啡廳碰面', '約在公司附近的全家見面',
    '約週三拜訪，老闆在新店開咖啡廳', '拜訪老闆，工廠要搬到五股測試路8號', '公司在三重測試路8號', '約明天早上，資料寄到新莊測試路8號', '跟老闆約下週二', ''].forEach((t) => assert.equal(p(t), null, t));
});
test('行政區', () => {
  assert.equal(Where.distOf('新莊中正路1號').district, '新莊區');
  assert.equal(Where.distOf('中山路1號'), null);
  assert.equal(Where.distOf('某某咖啡'), null);
});
