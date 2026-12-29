"use client";

import dynamic from "next/dynamic";

// A server layout can reference this client boundary without preloading the
// entire optional workspace on every public route.
const PreviewEntry = dynamic(() => import("./Preview"));
export default PreviewEntry;
