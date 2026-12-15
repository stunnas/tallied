// Tallied's setup guide (template/README.md) and the steps the command's messages send people to. Each link is to the
// guide on main; a test checks every anchor matches a heading there.

const GUIDE = "https://github.com/stunnas/tallied/blob/main/template/README.md";

export interface GuideStep {
  readonly title: string;
  readonly url: string;
}

const step = (title: string, anchor: string): GuideStep => ({ title, url: `${GUIDE}#${anchor}` });

/** Where the guide carries on from when the command didn't make the run App. */
export const NEXT_STEP = step("Step 4: Create your GitHub App", "step-4-create-your-github-app");

/** Storing the run App's client ID and key by hand. */
export const DETAILS_STEP = step(
  "Step 5: Give the App's details to your repo",
  "step-5-give-the-apps-details-to-your-repo",
);

/** Installing the run App, for every message about one not yet installed. */
export const INSTALL_STEP = step("Step 6: Install the App", "step-6-install-the-app");

/** Where the guide carries on from once the command has made and installed the run App. */
export const FIRST_RUN = step("Step 7: Run it and approve", "step-7-run-it-and-approve");

/** Where the guide carries on from once the first run has published. */
export const CARDS_STEP = step("Step 8: Put the cards on your profile", "step-8-put-the-cards-on-your-profile");

/** The guide itself. */
export const GUIDE_URL = GUIDE;
