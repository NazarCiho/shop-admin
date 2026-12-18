const assert = require("node:assert/strict");
const {filterQueue, matchesQueue, deliveryLabel} = require("./inbox.js");
const tickets = [
  {id:3,user_id:101,status:"open",question_text:"Ошибка оплаты",refund_purchase_id:42},
  {id:6,user_id:102,status:"answered",reply_text:"Проверяем",delivery_status:"pending"},
  {id:5,user_id:103,status:"answered",delivery_status:"failed"},
  {id:1,user_id:104,status:"open"},
];
const ids = (key="all",q="",sort="priority") =>
  filterQueue(tickets,key,q,sort,{104:"Мария"}).map(t=>t.id);
assert.deepEqual(ids(),[5,1,3,6]);
assert.deepEqual(ids("all","мАрИя"),[1]);
assert.deepEqual(ids("refund","#42"),[3]);
assert.deepEqual(ids("all","оплаты"),[3]);
assert.deepEqual(ids("open","","new"),[3,1]);
assert.deepEqual(ids("answered","","old"),[5,6]);
assert.deepEqual(ids("failed"),[5]);
assert.deepEqual(ids("open","Проверяем"),[]);
assert.equal(matchesQueue(tickets[0],"answered"),false);
assert.equal(deliveryLabel(tickets[1]),"В очереди");
assert.equal(deliveryLabel(tickets[2]),"Не доставлено");
assert.deepEqual(tickets.map(t=>t.id),[3,6,5,1]);
console.log("12 inbox checks passed");
