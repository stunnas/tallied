// The Projects card's trophies. Starred and Followed read the stars and followers as they were when the file was made,
// not the year.

import { isActive } from "../metrics/scope.ts";
import { type Definition, earnedIf, LINES_FROM, ladder, MIN_LINES, percent } from "./year.ts";

export const PROJECT_TROPHIES: readonly Definition[] = [
  {
    id: "shipped",
    name: "Shipped",
    about: "A release published",
    card: "projects",
    measure: (year) => earnedIf(year.releases.releases > 0),
  },
  {
    id: "shipper",
    name: "Shipper",
    about: "Releases published",
    card: "projects",
    levels: ladder(2, 3, 5, 10, 25),
    measure: (year) => year.releases.releases,
  },
  {
    id: "test-minded",
    name: "Test Minded",
    about: "Share of lines changed in tests",
    detail: "Share of lines changed in test files",
    from: LINES_FROM,
    unit: "%",
    card: "projects",
    // The share of lines changed in tests, in percent, from 1,000 lines or more.
    levels: ladder(10, 20, 30, 40, 50),
    measure: (year) => {
      const share = year.testShare;
      return share === undefined || share.lines < MIN_LINES ? undefined : percent(share.share);
    },
  },
  {
    id: "starred",
    name: "Starred",
    about: "Stars on your most-starred repo",
    detail: "Stars on your most-starred public or named repo",
    span: "the stars on your public and named repos as they are when the data file is made",
    card: "projects",
    // The most stars on one public or named repo as of the file's day, never saying which.
    levels: ladder(5, 10, 25, 50, 100),
    measure: (year) => Math.max(0, ...year.file.repos.map((repo) => ("stars" in repo ? (repo.stars ?? 0) : 0))),
  },
  {
    id: "followed",
    name: "Followed",
    about: "Followers",
    span: "the followers as they are when the data file is made",
    card: "projects",
    // Followers as of the file's day.
    levels: ladder(5, 10, 25, 50, 100),
    measure: (year) => year.file.followers ?? 0,
  },
  {
    id: "many-projects",
    name: "Many Projects",
    about: "Repos with activity",
    card: "projects",
    // Repos with activity, counted from per-repo rows, so never naming one.
    levels: ladder(2, 3, 5, 7, 10),
    measure: (year) => new Set(year.repoRows.filter(isActive).map((row) => row.repo)).size,
  },
];
