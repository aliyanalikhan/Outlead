import { ExactSample } from "./sample-exact";
import { SafeSample } from "./sample-safe";

/** Local development shows the design file word for word; anything deployed shows the labelled version. */
export const SampleApp = process.env.NODE_ENV === "development" ? ExactSample : SafeSample;
