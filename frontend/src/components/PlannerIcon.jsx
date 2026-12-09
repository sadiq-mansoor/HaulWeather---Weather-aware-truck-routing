import React from "react";

const marks = {
  route: "M6 21v-5a4 4 0 0 1 4-4h4a4 4 0 0 0 4-4V3M3 18l3 3 3-3M15 6l3-3 3 3",
  map: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15",
  locate:
    "M12 3v3m0 12v3M3 12h3m12 0h3M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM12 12h.01",
  swap: "M8 20V4L5 7m3-3 3 3m5-3v16l-3-3m3 3 3-3",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7v5l3 2",
  cargo: "M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4m-8 4v10M8 5l8 4",
  wind: "M3 8h13a2.5 2.5 0 1 0-2.5-2.5M3 12h16a2 2 0 1 1-2 2M3 16h8a2.5 2.5 0 1 1-2.5 2.5",
  checkpoints: "M4 5h2v2H4zm0 6h2v2H4zm0 6h2v2H4zM10 6h10m-10 6h10m-10 6h10",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  check: "m5 12 4 4L19 6",
};

export default function PlannerIcon({ name }) {
  return (
    <svg
      aria-hidden="true"
      className="planner-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={marks[name]} />
    </svg>
  );
}
