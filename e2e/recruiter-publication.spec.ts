import { e2eBaseUrl, test, expect } from "./fixtures";
import {
  buildOpportunityRules,
  type BuildOpportunityRulesInput,
} from "../src/features/eligibility/domain/opportunity-conditions";
import type { RuleDefinition } from "../src/features/eligibility/domain/types";
import {
  makeupCertificationV2Locked,
  makeupCertificationV2Metadata,
} from "../src/features/eligibility/templates/makeup-certification-v2";

test("publishes an authenticated recruiter opportunity and returns private workflow links", async ({
  browser,
  pilotData,
}) => {
  const longProcedure = "LivePublicationVerification".repeat(5);
  const context = await browser.newContext({
    baseURL: e2eBaseUrl,
    storageState: pilotData.recruiterOne.storageState,
  });

  try {
    const page = await context.newPage();
    await page.goto("/opportunities/new");
    await expect(
      page.getByRole("heading", { name: "Create opportunity" }),
    ).toBeVisible();

    await page.getByLabel("Procedure").fill(longProcedure);
    await page.getByLabel("Starts at").fill(localDateTime(8));
    await page.getByLabel("Closes at").fill(localDateTime(7));
    await page
      .getByLabel("Benefit description")
      .fill("Hair service at no charge");
    await page
      .getByRole("button", { name: "Hair length Add condition" })
      .click();
    const initialQuestion = "현재 머리카락이 어깨 아래까지 내려오나요?";
    const applicantQuestion = "현재 머리카락이 쇄골 아래까지 내려오나요?";
    await page.getByLabel("Question · Hair length").fill(initialQuestion);
    await page.getByLabel("Expected answer · Hair length").selectOption("yes");
    await page
      .getByLabel("Condition type · Hair length")
      .selectOption("preferred");
    await page.getByRole("button", { name: "Preview opportunity" }).click();
    await expect(
      page
        .getByRole("region", { name: "Review items" })
        .getByText(initialQuestion),
    ).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.getByText(longProcedure, { exact: true }).evaluate((value) => {
        const grid = value.closest("dl");
        if (grid === null) return false;
        const text = document.createRange();
        text.selectNodeContents(value);
        return (
          text.getBoundingClientRect().right <=
          grid.getBoundingClientRect().right
        );
      }),
    ).toBe(true);

    const hardRuleConfirmations = page.getByLabel(/^Confirm hard rule:/);
    const hardRuleCount = await hardRuleConfirmations.count();
    expect(hardRuleCount).toBeGreaterThan(0);
    for (let index = 0; index < hardRuleCount; index += 1) {
      await hardRuleConfirmations.nth(index).check();
    }

    await page.getByLabel("Question · Hair length").fill(applicantQuestion);
    await expect(
      page.getByRole("region", { name: "Opportunity preview" }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Preview opportunity" }).click();
    await expect(
      page
        .getByRole("region", { name: "Review items" })
        .getByText(applicantQuestion),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Publish opportunity" }),
    ).toBeDisabled();
    for (const confirmation of await page
      .getByLabel(/^Confirm hard rule:/)
      .all()) {
      await confirmation.check();
    }

    await page.getByRole("button", { name: "Publish opportunity" }).click();
    await expect(page.getByText("Opportunity published.")).toBeVisible();
    const applicantLink = page.getByRole("link", { name: "Applicant link" });
    const recruiterLink = page.getByRole("link", {
      name: "Recruiter review link",
    });
    await expect(applicantLink).toHaveAttribute(
      "href",
      /^\/opportunities\/[0-9a-f-]+\/apply$/,
    );
    await expect(recruiterLink).toHaveAttribute(
      "href",
      /^\/recruiter\/opportunities\/[0-9a-f-]+\/applications$/,
    );
    expect((await applicantLink.boundingBox())?.height).toBeGreaterThanOrEqual(
      44,
    );
    expect((await recruiterLink.boundingBox())?.height).toBeGreaterThanOrEqual(
      44,
    );
    const applicantPath = await applicantLink.getAttribute("href");
    expect(applicantPath).not.toBeNull();
    await page.goto(applicantPath!);
    await expect(
      page.getByRole("group", { name: applicantQuestion }),
    ).toBeVisible();
    await page
      .getByRole("group", { name: "Are you at least 19 years old?" })
      .getByLabel("Yes")
      .check();
    await page
      .getByRole("group", { name: "Can you attend at the listed time?" })
      .getByLabel("Yes")
      .check();
    await page
      .getByRole("group", { name: applicantQuestion })
      .getByLabel("No")
      .check();
    await page.getByRole("button", { name: "Check eligibility" }).click();
    await expect(
      page.getByRole("heading", { name: "You can apply" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Complete application" }).click();
    await page
      .getByLabel("Name or preferred name")
      .fill("Preferred Review Applicant");
    await page.getByLabel("Phone number").fill("01055556666");
    await page.getByLabel("Date of birth").fill("1990-01-01");
    await page
      .getByLabel("I consent to personal-data processing for this application.")
      .check();
    await page.getByRole("button", { name: "Submit application" }).click();
    await expect(
      page.getByRole("heading", {
        name: "Upload a photo to complete your application",
      }),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});

test("rejects a makeup exam date outside the template's exam year", async ({
  browser,
  pilotData,
}) => {
  const examYear = makeupCertificationV2Metadata.applicableExamYear;
  const otherYear = Math.max(examYear, new Date().getFullYear()) + 1;
  const context = await browser.newContext({
    baseURL: e2eBaseUrl,
    storageState: pilotData.recruiterOne.storageState,
  });

  try {
    const page = await context.newPage();
    await page.goto("/opportunities/new");
    await page.getByLabel("Category").selectOption("makeup_certification");
    await page.getByLabel("Procedure").fill("Makeup practical exam model");
    await page.getByLabel("Starts at").fill(`${otherYear}-06-02T10:00`);
    await page.getByLabel("Closes at").fill(`${otherYear}-06-01T10:00`);
    await page.getByLabel("Benefit type").selectOption("cash");
    await page.getByLabel("Cash amount").fill("100000");
    await page.getByLabel("Benefit description").fill("Cash after the exam");
    await page.getByLabel("Required model sex").selectOption("female");
    await page.getByRole("button", { name: "Preview opportunity" }).click();
    await expect(
      page.getByText(
        `Only ${examYear} exam dates can be published with this template.`,
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Opportunity preview" }),
    ).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("sends a source-aligned makeup opportunity with recruiter-selected model sex", async ({
  browser,
  pilotData,
}) => {
  const context = await browser.newContext({
    baseURL: e2eBaseUrl,
    storageState: pilotData.recruiterOne.storageState,
  });

  try {
    const preferredQuestion =
      "Can you receive the bridal eye makeup described here?";
    const page = await context.newPage();
    // The template accepts dates in its own exam year only, so the real clock would expire this test.
    // The local server keeps the real clock, so the test answers the publication request itself.
    // The publish-opportunity Deno test covers the server with its own pinned clock.
    await page.clock.setFixedTime(new Date("2026-11-01T00:00:00Z"));
    const opportunityId = pilotData.makeupExamOpportunityId;
    const publications: MakeupPublicationRequest[] = [];
    await page.route("**/functions/v1/publish-opportunity", async (route) => {
      publications.push(
        route.request().postDataJSON() as MakeupPublicationRequest,
      );
      await route.fulfill({
        status: 201,
        headers: { "Access-Control-Allow-Origin": "*" },
        json: {
          opportunityId,
          applicantPath: `/opportunities/${opportunityId}/apply`,
          recruiterReviewPath: `/recruiter/opportunities/${opportunityId}/applications`,
        },
      });
    });
    await page.goto("/opportunities/new");
    await page.getByLabel("Category").selectOption("makeup_certification");
    await page.getByLabel("Procedure").fill("2026 makeup practical exam model");
    await page.getByLabel("Starts at").fill("2026-12-01T10:00");
    await page.getByLabel("Closes at").fill("2026-11-30T18:00");
    await page.getByLabel("Benefit type").selectOption("cash");
    await page.getByLabel("Cash amount").fill("100000");
    await page.getByLabel("Benefit description").fill("Cash after the exam");
    await page.getByRole("button", { name: "Preview opportunity" }).click();
    await expect(
      page.getByText("Select the required model sex."),
    ).toBeVisible();

    await page.getByLabel("Required model sex").selectOption("female");
    await page
      .getByRole("button", { name: "Target makeup Add condition" })
      .click();
    await page.getByLabel("Question · Target makeup").fill(preferredQuestion);
    await page
      .getByLabel("Expected answer · Target makeup")
      .selectOption("yes");
    await page
      .getByLabel("Condition type · Target makeup")
      .selectOption("preferred");
    await expect(
      page.getByText("Do you currently have eyelash extensions?"),
    ).toBeVisible();
    await expect(page.getByText(/tattoo or henna/i)).toHaveCount(0);
    await page.setViewportSize({ width: 320, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.getByRole("button", { name: "Preview opportunity" }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await expect(page.getByText("Applicable exam year: 2026")).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Review items" })
        .getByText("Do you currently have eyelash extensions?"),
    ).toBeVisible();
    const hardRuleConfirmations = page.getByLabel(/^Confirm hard rule:/);
    const hardRuleCount = await hardRuleConfirmations.count();
    for (let index = 0; index < hardRuleCount; index += 1) {
      await hardRuleConfirmations.nth(index).check();
    }
    await page.getByRole("button", { name: "Publish opportunity" }).click();
    await expect(page.getByText("Opportunity published.")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Applicant link" }),
    ).toHaveAttribute("href", `/opportunities/${opportunityId}/apply`);
    await expect(
      page.getByRole("link", { name: "Recruiter review link" }),
    ).toHaveAttribute(
      "href",
      `/recruiter/opportunities/${opportunityId}/applications`,
    );

    expect(publications).toHaveLength(1);
    const { confirmedHardRuleIds, draft } = publications[0]!;
    expect(draft).toMatchObject({
      category: "makeup_certification",
      requiredModelSex: "female",
      rulesetId: makeupCertificationV2Metadata.id,
      rulesetVersion: makeupCertificationV2Metadata.version,
    });
    expect(draft.conditions).toEqual([
      expect.objectContaining({
        effect: "needs_review",
        expected: true,
        question: { en: preferredQuestion, ko: preferredQuestion },
      }),
    ]);
    expect(draft.rules).toEqual(
      buildOpportunityRules({
        category: "makeup_certification",
        conditions: draft.conditions,
        requiredModelSex: "female",
        rulesetVersion: 2,
      }),
    );
    expect([...confirmedHardRuleIds].sort()).toEqual(
      draft.rules
        .filter((rule) => rule.effect === "hard_fail")
        .map((rule) => rule.id)
        .sort(),
    );
  } finally {
    await context.close();
  }
});

test("submits an application to a published 2026 makeup opportunity", async ({
  browser,
  pilotData,
}) => {
  const preferredQuestion = pilotData.makeupExamPreferredQuestion;
  const context = await browser.newContext({
    baseURL: e2eBaseUrl,
    storageState: pilotData.recruiterOne.storageState,
  });

  try {
    const page = await context.newPage();
    await page.goto(
      `/opportunities/${pilotData.makeupExamOpportunityId}/apply`,
    );
    await expect(
      page.getByRole("group", {
        name: "This opportunity requests a female model. Does that apply to you?",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("group", {
        name: "Do you currently have eyelash extensions?",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("group", { name: preferredQuestion }),
    ).toBeVisible();
    await expect(
      page.getByRole("group", {
        name: "Are you 55 or younger under the 2026 exam's birth-year rule?",
      }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("group", { name: "Are you at least 19 years old?" }),
    ).toHaveCount(0);
    const birthDate = page.getByLabel("Date of birth (2026 exam age check)");
    await page.setViewportSize({ width: 320, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    for (const rule of makeupCertificationV2Locked("female")) {
      if (rule.field === "isWithinMakeupAgeLimit" || rule.field === "isAdult")
        continue;
      const question = rule.question?.en;
      if (question === undefined || typeof rule.expected !== "boolean") {
        throw new Error(`Makeup rule ${rule.id} lacks a yes/no question.`);
      }
      await page
        .getByRole("group", { name: question })
        .getByLabel(rule.expected ? "Yes" : "No")
        .check();
    }
    await page
      .getByRole("group", { name: preferredQuestion })
      .getByLabel("No")
      .check();
    // Always under 19, whatever year the test runs in.
    await birthDate.fill(`${new Date().getFullYear() - 16}-01-01`);
    await page.getByRole("button", { name: "Check eligibility" }).click();
    await expect(
      page.getByRole("heading", {
        name: "You do not meet the eligibility requirements",
      }),
    ).toBeVisible();
    await birthDate.fill("1970-12-31");
    await page.getByRole("button", { name: "Check eligibility" }).click();
    await expect(
      page.getByRole("heading", {
        name: "You do not meet the eligibility requirements",
      }),
    ).toBeVisible();
    await birthDate.fill("1971-01-01");
    await page.getByRole("button", { name: "Check eligibility" }).click();
    await expect(
      page.getByRole("heading", { name: "You can apply" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Complete application" }).click();
    await page
      .getByLabel("Name or preferred name")
      .fill("2026 Makeup Applicant");
    await page.getByLabel("Phone number").fill("01055557777");
    await page
      .getByLabel("I consent to personal-data processing for this application.")
      .check();
    await page.getByRole("button", { name: "Submit application" }).click();
    await expect(
      page.getByRole("heading", { name: "Application received" }),
    ).toBeVisible();
    await page.goto(
      `/recruiter/opportunities/${pilotData.makeupExamOpportunityId}/applications`,
    );
    await expect(
      page.getByRole("heading", { name: "2026 Makeup Applicant" }),
    ).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await expect(
      page
        .getByRole("region", { name: "Application answers" })
        .getByText(`${preferredQuestion}: No`),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});

interface MakeupPublicationRequest {
  confirmedHardRuleIds: string[];
  draft: BuildOpportunityRulesInput & {
    rules: RuleDefinition[];
    rulesetId: string;
  };
}

function localDateTime(daysFromNow: number): string {
  const value = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1_000);
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(
    value.getDate(),
  )}T${pad(value.getHours())}:${pad(value.getMinutes())}`;
}
