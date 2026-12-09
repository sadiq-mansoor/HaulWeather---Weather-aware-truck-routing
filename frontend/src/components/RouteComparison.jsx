import React, { useState } from "react";
import {
  duration,
  exportCheckpoints,
  miles,
  riskColor,
  riskName,
  riskNames,
  time as formatTime,
} from "../lib";
import PlannerIcon from "./PlannerIcon";
import "./comparison.css";

function routeStatus(route, recommended) {
  if (route.id === recommended) return "Recommended";
  if (route.summary.worst === 4 || route.summary.riskMiles[4] > 0)
    return "No Travel";
  if (route.summary.unknownMiles > 0) return "Incomplete";
  return "";
}

const asMiles = (value) =>
  `${value > 0 && value < 0.05 ? "<0.1" : miles(value)} mi`;

const weatherColumns = [
  {
    key: "severe",
    label: "Severe weather",
    value: ({ summary }) =>
      summary.unknownMiles ? null : summary.riskMiles[3],
    format: asMiles,
    color: riskColor(3),
  },
  {
    key: "high",
    label: "High risk",
    value: ({ summary }) =>
      summary.unknownMiles ? null : summary.riskMiles[2],
    format: asMiles,
    color: riskColor(2),
  },
  {
    key: "average",
    label: "Avg. risk",
    value: ({ summary }) => summary.rankedAverage,
    format: (value) => `${value.toFixed(1)} / 4`,
    color: "#6b6b6b",
    max: 4,
  },
];

function comparisonColumns(result) {
  const metrics = new Set(result.routes.map((route) => route.comparisonMetric));
  const decisive = weatherColumns.filter((column) => metrics.has(column.key));
  if (
    !result.recommended &&
    result.routes.some((route) => route.summary.riskMiles[4] > 0)
  ) {
    decisive.push({
      label: "No Travel",
      value: ({ summary }) =>
        summary.riskMiles[4] || (summary.unknownMiles ? null : 0),
      format: asMiles,
      color: riskColor(4),
    });
  }
  if (!decisive.length) {
    decisive.push(...weatherColumns.slice(0, 1));
    if (!result.recommended) {
      decisive[0] = {
        label: "Missing forecast",
        value: ({ summary }) => summary.unknownMiles,
        format: asMiles,
        color: riskColor(null),
      };
    }
  }
  return [
    {
      label: "Drive time",
      value: (route) => route.seconds,
      format: duration,
      color: "#414141",
    },
    ...decisive,
  ].map((column) => ({
    ...column,
    max:
      column.max ??
      (Math.max(...result.routes.map((route) => column.value(route) ?? 0)) ||
        1),
  }));
}

function RiskProfile({ summary }) {
  const bands = [...summary.riskMiles, summary.unknownMiles]
    .map((distance, index) => ({
      distance,
      label: riskNames[index] ?? "Unknown",
      color: riskColor(index === riskNames.length ? null : index),
    }))
    .filter(({ distance }) => distance > 0);

  return (
    <span className="exposure-profile">
      <span className="exposure-track" aria-hidden="true">
        {bands.map(({ distance, label, color }) => (
          <span key={label} style={{ flexGrow: distance, background: color }} />
        ))}
      </span>
      <span className="exposure-values">
        {bands.map(({ distance, label, color }) => (
          <span key={label}>
            <i style={{ background: color }} aria-hidden="true" />
            {asMiles(distance)} {label.toLowerCase()}
          </span>
        ))}
      </span>
    </span>
  );
}

function CheckpointDetails({ result, route }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <section
      className="checkpoint-report"
      aria-label={`Route ${route.id} details`}
    >
      <div className="report-toolbar">
        <h3>
          <button
            type="button"
            className="report-disclosure"
            aria-expanded={expanded}
            aria-controls="checkpoint-table checkpoint-metrics"
            onClick={() => setExpanded(!expanded)}
          >
            <span className="sr-only">{expanded ? "Hide" : "View"} </span>
            <PlannerIcon name="checkpoints" />
            Route {route.id} checkpoints
            <span className="reading-count" aria-hidden="true">
              ({route.points.length})
            </span>
          </button>
        </h3>
        <button
          className="report-link export-button"
          type="button"
          onClick={() => exportCheckpoints(result, route)}
        >
          Export checkpoints
        </button>
      </div>
      <dl
        id="checkpoint-metrics"
        className={`detail-metrics ${expanded ? "" : "screen-hidden"}`}
      >
        <div>
          <dt>Peak risk</dt>
          <dd>
            <i style={{ background: riskColor(route.summary.worst) }} />
            {riskName(route.summary.worst)}
          </dd>
        </div>
        <div>
          <dt>Average risk</dt>
          <dd>
            {route.summary.averageRisk == null
              ? "Unavailable"
              : `${route.summary.rankedAverage.toFixed(1)} / 4`}
          </dd>
        </div>
        <div>
          <dt>Unknown miles</dt>
          <dd>{miles(route.summary.unknownMiles)} mi</dd>
        </div>
        <div className="details-exposure">
          <dt>Weather exposure</dt>
          <dd>
            <RiskProfile summary={route.summary} />
          </dd>
        </div>
      </dl>
      {!route.preciseEta && (
        <p className="report-note">
          Arrival times are estimated from distance because segment timing was
          unavailable.
        </p>
      )}
      <div
        className={`checkpoint-readings ${expanded ? "" : "screen-hidden"}`}
        id="checkpoint-table"
        tabIndex="0"
        role="region"
        aria-label="Route checkpoint details"
      >
        <table>
          <caption>
            Route {route.id} weather at arrival
            {result.scenario
              ? " · Recorded weather"
              : result.demo
                ? " · Simulated data"
                : ""}
          </caption>
          <thead>
            <tr>
              <th scope="col">Mile</th>
              <th scope="col">Arrival time</th>
              <th scope="col">Risk</th>
              <th scope="col">
                Wind <span>mph</span>
              </th>
              <th scope="col">
                Gusts <span>mph</span>
              </th>
              <th scope="col">
                Rain <span>in/hr</span>
              </th>
              <th scope="col">
                Snow <span>in/hr</span>
              </th>
              <th scope="col">Rule triggered</th>
            </tr>
          </thead>
          <tbody>
            {route.points.map((point, index) => (
              <tr key={index}>
                <td>{miles(point.mile)}</td>
                <td>{formatTime(point.eta, result.zone)}</td>
                <td>
                  <span className="reading-risk">
                    <i style={{ background: riskColor(point.risk) }} />
                    {riskName(point.risk)}
                  </span>
                </td>
                <td>{point.weather?.wind.toFixed(1) ?? "—"}</td>
                <td>{point.weather?.gust?.toFixed(1) ?? "—"}</td>
                <td>{point.weather?.rain.toFixed(2) ?? "—"}</td>
                <td>{point.weather?.snow.toFixed(2) ?? "—"}</td>
                <td>{point.why ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function RouteComparison({ result, selected, onSelect }) {
  const route = result.routes.find((item) => item.id === selected);
  const options = [...result.routes].sort(
    (a, b) =>
      Number(b.id === result.recommended) - Number(a.id === result.recommended),
  );
  const columns = comparisonColumns(result);
  return (
    <section className="route-ledger" aria-label="Route comparison">
      <div className="route-board" style={{ "--metric-count": columns.length }}>
        <div className="metric-grid metric-heading" aria-hidden="true">
          {columns.map(({ label, color }) => (
            <span key={label}>
              <i style={{ background: color }} />
              {label}
            </span>
          ))}
        </div>
        <ul className="route-options" role="list">
          {options.map((item) => {
            const active = item.id === selected;
            const status = routeStatus(item, result.recommended);
            return (
              <li key={item.id} className={active ? "selected-option" : ""}>
                <button
                  className={`route-card ${active ? "active" : ""}`}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelect(item.id)}
                >
                  <span className="route-indicator" aria-hidden="true">
                    {active && <PlannerIcon name="check" />}
                  </span>
                  <span className="option-heading">
                    <span className="option-name">Route {item.id}</span>
                    {status && (
                      <span
                        className={`route-status ${status.toLowerCase().replace(" ", "-")}`}
                      >
                        {status === "Incomplete" ? "Forecast gap" : status}
                        {status === "No Travel" && result.recommended
                          ? ` · ${asMiles(item.summary.riskMiles[4])}`
                          : ""}
                      </span>
                    )}
                  </span>
                  <span className="option-data">
                    <span className="metric-grid">
                      {columns.map(({ label, value, format, max, color }) => {
                        const amount = value(item);
                        return (
                          <span key={label} className="option-metric">
                            <span className="sr-only">{label} </span>
                            <strong>
                              {amount == null ? "—" : format(amount)}
                            </strong>
                            <span className="metric-track" aria-hidden="true">
                              <span
                                style={{
                                  width: `${((amount ?? 0) / max) * 100}%`,
                                  background: color,
                                }}
                              />
                            </span>
                          </span>
                        );
                      })}
                    </span>
                    <span className="option-arrival">
                      <span>
                        {miles(item.mile)} mi{item.detour && " · Detour"}
                      </span>
                      <span>
                        <PlannerIcon name="clock" />{" "}
                        {formatTime(item.eta, result.zone)}
                      </span>
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <CheckpointDetails route={route} result={result} />
    </section>
  );
}
