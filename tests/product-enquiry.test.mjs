import test from "node:test";
import assert from "node:assert/strict";
import { automaticSelection, pageRequest, amount } from "../src/utils/productEnquiry.ts";

test("only a unique exact match opens automatically", () => {
  const item = { item_code: "HP", exact_match: 1 };
  assert.equal(automaticSelection({}, {items:[item]}).item_code, "HP");
  assert.equal(automaticSelection({}, {items:[item,item]}), undefined);
  assert.equal(automaticSelection({}, {items:[{item_code:"HP"}]}), undefined);
  assert.equal(automaticSelection({offset:15}, {items:[item]}), undefined);
});

test("paging never resends voice or question text and preserves the requested calculation", () => {
  const next = pageRequest({question:"What price for 20%?"}, {query:"Toner",section:"margin",target:20,next_offset:15});
  assert.equal(next.query, "Toner");
  assert.equal(next.target, 20);
  assert.equal(next.offset, 15);
  assert.equal("question" in next, false);
});

test("customer history stays filtered to the current item and customer", () => {
  const next = pageRequest({customer:"007"}, {item:{item_code:"A"}, section:"sales",next_offset:10});
  assert.equal(next.customer, "007");
  assert.equal(next.item_code, "A");
  assert.equal(next.section, "sales");
});

test("margin validation supports decimal keyboards and rejects impossible prices", () => {
  assert.equal(amount("12,50","price"),12.5);
  assert.equal(amount("0","target"),0);
  assert.equal(amount("100","target"),undefined);
  for (const value of ["", "-1","NaN","0","Infinity","1e4"]) assert.equal(amount(value,"price"),undefined);
});
