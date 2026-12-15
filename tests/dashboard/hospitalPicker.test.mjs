// Where the hospital picker sits (src/lib/hospitalPicker): a page that places it in its own strip,
// or a page the hospital does not change, takes it off the header for as long as it is on screen.
// Run: npm run test:dashboard
import test from "node:test";
import assert from "node:assert/strict";
import { claimHospitalPicker, hospitalPickerClaimed, subscribeHospitalPicker } from "../../src/lib/hospitalPicker.ts";

test("the header keeps the picker until a page claims it, and gets it back on release", () => {
  assert.equal(hospitalPickerClaimed(), false);
  const release = claimHospitalPicker();
  assert.equal(hospitalPickerClaimed(), true);
  release();
  assert.equal(hospitalPickerClaimed(), false);
});

test("two claims (the page leaving and the next arriving) hold it until both are released", () => {
  const a = claimHospitalPicker();
  const b = claimHospitalPicker();
  a();
  assert.equal(hospitalPickerClaimed(), true);
  b();
  assert.equal(hospitalPickerClaimed(), false);
});

test("a release called twice frees only its own claim", () => {
  const a = claimHospitalPicker();
  const b = claimHospitalPicker();
  a();
  a();
  assert.equal(hospitalPickerClaimed(), true, "b still holds it");
  b();
  assert.equal(hospitalPickerClaimed(), false);
});

test("the header hears every change, and stops hearing once it unsubscribes", () => {
  let heard = 0;
  const off = subscribeHospitalPicker(() => { heard += 1; });
  const release = claimHospitalPicker();
  release();
  assert.equal(heard, 2);
  off();
  claimHospitalPicker()();
  assert.equal(heard, 2);
});
