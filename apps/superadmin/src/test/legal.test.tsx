import { legalSuite } from "@cbpupsis/account/testing";

import indexHtml from "../../index.html?raw";
import { session } from "../lib/auth";
import * as fixtures from "./fixtures";
import { renderApp } from "./renderApp";

// FR-008 in this portal: /privacy and /terms open to anyone, the links on sign-in, the robots
// tag before and after sign-in, and sessionStorage cleared on sign-out.
legalSuite({ ...fixtures, session, renderApp }, { indexHtml, indexable: false });
