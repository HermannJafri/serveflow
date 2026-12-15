import assert from "node:assert/strict";
import test from "node:test";
import { CSV_BOM, csvCell, toCsv } from "./csv.ts";

test("a plain cell is written as it is, an empty one as nothing", () => {
  assert.equal(csvCell("home"), "home");
  assert.equal(csvCell(42), "42");
  assert.equal(csvCell(0), "0");
  assert.equal(csvCell(false), "false");
  assert.equal(csvCell(null), "");
  assert.equal(csvCell(undefined), "");
});

test("commas, quotes and line breaks put the cell in quotes, and quotes are doubled", () => {
  assert.equal(csvCell("a,b"), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell("line one\nline two"), '"line one\nline two"');
  assert.equal(csvCell("carriage\rreturn"), '"carriage\rreturn"');
});

test("Hindi text is kept as it is", () => {
  assert.equal(csvCell("राहुल शर्मा"), "राहुल शर्मा");
  assert.equal(csvCell("राहुल, शर्मा"), '"राहुल, शर्मा"');
});

test("a file starts with the byte-order mark Excel needs, has a header, and ends rows with CRLF", () => {
  const csv = toCsv(
    [
      { header: "Screen", value: (row) => row.name },
      { header: "Views", value: (row) => row.views },
    ],
    [{ name: "Home, main", views: 12 }, { name: "Checkout", views: 3 }],
  );
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.equal(csv, `${CSV_BOM}Screen,Views\r\n"Home, main",12\r\nCheckout,3\r\n`);
  assert.equal(toCsv([{ header: "A", value: () => 1 }], [], { bom: false }), "A\r\n");
});

test("only the rows given are written: an empty table is just its header", () => {
  assert.equal(toCsv([{ header: "Screen", value: () => "" }], []), `${CSV_BOM}Screen\r\n`);
});

test("text that would run as a spreadsheet formula is defused; numbers are left alone", () => {
  assert.equal(csvCell("=SUM(A1:A9)"), "'=SUM(A1:A9)");
  assert.equal(csvCell("+91 98765"), "'+91 98765");
  assert.equal(csvCell("@cmd"), "'@cmd");
  assert.equal(csvCell("-risky"), "'-risky");
  assert.equal(csvCell(-5), "-5");
  assert.equal(csvCell("-5"), "-5");
  assert.equal(csvCell("a=b"), "a=b");
});

test("formula prefixes hidden behind whitespace are escaped", () => {
  for (const value of ["  =SUM(A1)", " +2", "  @test", " -1+2", "\n=1"]) {
    assert.ok(csvCell(value).replace(/^"/, "").startsWith("'"));
  }
  assert.equal(csvCell(-125.45), "-125.45");
});
