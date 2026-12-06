import { test } from "node:test";
import assert from "node:assert/strict";
import { databaseRegion, fromAddress, workerConfig } from "./provision.mjs";

test("adds the Cloudflare email binding only when asked, limited to the sender", () => {
  assert.equal(fromAddress("Saralix <no-reply@saralix.com>"), "no-reply@saralix.com");
  const base = { hyperdriveId: "h", appUrl: "https://app.saralix.com", customDomain: "app.saralix.com" };
  assert.equal(workerConfig({ ...base, emailFrom: "Saralix <no-reply@saralix.com>", emailService: "" }).send_email, undefined);
  assert.deepEqual(workerConfig({ ...base, emailFrom: "Saralix <no-reply@saralix.com>", emailService: "cloudflare" }).send_email, [{ name: "EMAIL", allowed_sender_addresses: ["no-reply@saralix.com"] }]);
});

test("reads the database region from a Neon host, never the rest of the address", () => {
  assert.deepEqual(databaseRegion("ep-cool-dust-a1b2c3-pooler.ap-southeast-1.aws.neon.tech"), { id: "aws-ap-southeast-1", place: "Singapore" });
  assert.deepEqual(databaseRegion("ep-x.ap-south-1.aws.neon.tech"), { id: "aws-ap-south-1", place: "Mumbai, India" });
  assert.deepEqual(databaseRegion("ep-x.eastus2.azure.neon.tech"), { id: "azure-eastus2", place: "Virginia, USA" });
  assert.equal(databaseRegion("db.example.com"), null);
  const c = workerConfig({ hyperdriveId: "h", appUrl: "https://app.saralix.com", customDomain: "app.saralix.com", emailFrom: "", emailService: "", dbRegion: { id: "aws-ap-southeast-1", place: "Singapore" }, filesLocation: "APAC" });
  assert.equal(c.vars.DATABASE_REGION, "aws-ap-southeast-1 (Singapore)");
  assert.equal(c.vars.FILES_LOCATION, "APAC");
});
