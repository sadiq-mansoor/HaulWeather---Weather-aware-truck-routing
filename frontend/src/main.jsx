import React, { Component, useEffect, useRef, useState } from "react";
import "./style.css";
import { createRoot } from "react-dom/client";
import { MapView } from "./map";
import { api, csrfToken, time } from "./lib";
import TripForm, { locations } from "./components/TripForm";
import ForecastControls from "./components/ForecastControls";
import RouteComparison from "./components/RouteComparison";
import MethodGuide from "./components/MethodGuide";
import PlannerIcon from "./components/PlannerIcon";

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    console.error("HaulWeather crashed:", error);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="message" role="alert">
          <strong>Something went wrong.</strong>
          <span>
            The planner hit an unexpected error. Your last comparison is gone;
            reload to start again.
          </span>
          <button
            type="button"
            className="secondary"
            onClick={() => window.location.reload()}
          >
            Reload the planner
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function App() {
  const [sample, setSample] = useState(null);
  const [query, setQuery] = useState(["", ""]);
  const [pick, setPick] = useState([null, null]);
  const [choices, setChoices] = useState([[], []]);
  const [departure, setDeparture] = useState("");
  const [cells, setCells] = useState([]);
  const [heatStatus, setHeatStatus] = useState("");
  const [waking, setWaking] = useState(false);
  const [load, setLoad] = useState("42000");
  const [spacing, setSpacing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [note, setNote] = useState("");
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState(1);
  const [hour, setHour] = useState(0);
  const [heat, setHeat] = useState(true);
  const errorRef = useRef(null);
  const rulesRef = useRef(null);
  const outcomeTitle = useRef(null);
  const workspaceRef = useRef(null);
  const mapTitle = useRef(null);
  const requestInFlight = useRef(false);
  const patch = (setter, index, value) =>
    setter((previous) =>
      previous.map((old, position) => (position === index ? value : old)),
    );

  useEffect(() => {
    if (note) errorRef.current?.focus();
  }, [note]);

  function changeQuery(index, value) {
    setSample(null);
    patch(setQuery, index, value);
    patch(setPick, index, null);
    patch(setChoices, index, []);
  }

  function chooseExample(kind) {
    setSample(kind);
    setQuery([
      kind === "closure" ? "Foothills, CO" : "Denver, CO",
      "Cheyenne, WY",
    ]);
    setPick([null, null]);
    setChoices([[], []]);
    setNote("");
    setDeparture("");
  }

  function swapLocations() {
    setSample(null);
    setQuery((previous) => [...previous].reverse());
    setPick((previous) => [...previous].reverse());
    setChoices((previous) => [...previous].reverse());
  }

  useEffect(() => {
    const scenario = new URLSearchParams(window.location.search).get(
      "scenario",
    );
    if (["storm", "closure"].includes(scenario)) {
      chooseExample(scenario);
      submit(null, true, scenario);
    }
  }, []);
  useEffect(() => {
    if (!busy) {
      setWaking(false);
      return;
    }
    const timer = setTimeout(() => setWaking(true), 4000);
    return () => clearTimeout(timer);
  }, [busy]);
  useEffect(() => {
    if (!result) return;
    let current = true;
    setHeatStatus("Loading corridor forecasts…");
    api("/api/heat/" + result.heatId + "/")
      .then((data) => {
        if (current) {
          setCells(data.cells);
          setHeatStatus("");
        }
      })
      .catch((error) => {
        if (current) setHeatStatus(error.message);
      });
    return () => {
      current = false;
    };
  }, [result]);
  async function submit(event, demo, scenario = null, resample = null) {
    event?.preventDefault();
    if (requestInFlight.current) return;
    setNote("");
    if (
      load.trim() === "" ||
      !Number.isFinite(Number(load)) ||
      Number(load) <= 0 ||
      Number(load) > 50000
    ) {
      setNote("Enter a load above 0 and at most 50,000 lb.");
      return;
    }
    if (!resample && !demo && query.some((value) => value.trim().length < 2)) {
      setNote(
        "Enter both an origin and a destination, or try the example trip.",
      );
      return;
    }
    requestInFlight.current = true;
    setBusy(true);
    setProgress(
      demo ? "Preparing the example trip…" : "Finding your locations…",
    );
    try {
      const matches =
        demo || resample
          ? [null, null]
          : await Promise.all(
              query.map(async (value, index) => {
                if (pick[index]) return pick[index];
                const data = await api(
                  `/api/places/?q=${encodeURIComponent(value.trim())}`,
                );
                if (!data.places.length)
                  throw new Error(
                    `No ${locations[index][0].toLowerCase()} found. Try the city with its full state or country name, or use latitude, longitude.`,
                  );
                if (data.places.length === 1) {
                  patch(setPick, index, data.places[0]);
                  return data.places[0];
                }
                patch(setChoices, index, data.places);
                return null;
              }),
            );
      if (!resample && !demo && matches.some((value) => !value)) {
        setNote(
          "Choose the matching location in each list, then compare routes again.",
        );
        return;
      }
      setProgress(
        demo
          ? scenario
            ? "Reading the recorded forecast…"
            : "Comparing simulated weather…"
          : "Comparing road routes and arrival-time forecasts…",
      );
      if (!csrfToken()) await api("/api/csrf/");
      const data = await api("/api/plan/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": csrfToken(),
        },
        body: JSON.stringify({
          ...(resample
            ? { departure: result.departure, routeSet: result.routeSet }
            : departure
              ? { departureLocal: departure }
              : { leaveInOneHour: true }),
          origin: matches[0],
          destination: matches[1],
          load: resample ? result.load : Number(load),
          spacing: resample ? resample.spacing : spacing,
          scenario,
          demo,
        }),
      });
      const previousHeight = workspaceRef.current?.offsetHeight;
      setCells([]);
      setResult({
        ...data,
        origin: resample
          ? result.origin
          : scenario === "closure"
            ? "Foothills, CO"
            : demo
              ? "Denver, CO"
              : matches[0].label,
        destination: resample
          ? result.destination
          : demo
            ? "Cheyenne, WY"
            : matches[1].label,
      });
      setSelected(data.recommended ?? data.leastBad ?? data.routes[0].id);
      setHour(0);
      if (!resample) {
        requestAnimationFrame(() => {
          outcomeTitle.current?.focus({ preventScroll: true });
          const panel = workspaceRef.current;
          if (
            panel &&
            previousHeight &&
            window.matchMedia(
              "(max-width: 800px) and (prefers-reduced-motion: no-preference)",
            ).matches
          ) {
            panel.animate(
              [
                { height: previousHeight + "px" },
                { height: panel.offsetHeight + "px" },
              ],
              { duration: 320, easing: "ease-out" },
            );
          }
        });
      }
    } catch (error) {
      setNote(error.message);
    } finally {
      setBusy(false);
      requestInFlight.current = false;
    }
  }

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to trip planner
      </a>
      <header className="top">
        <div className="top-inner">
          <a className="brand" href="#main" aria-label="HaulWeather">
            <strong>Haul</strong>Weather
          </a>
          <nav aria-label="Main navigation">
            <button
              type="button"
              className="guide-trigger"
              aria-haspopup="dialog"
              onClick={() => rulesRef.current?.showModal()}
            >
              <PlannerIcon name="wind" />
              Risk guide
            </button>
          </nav>
        </div>
      </header>
      <main className="shell" id="main" tabIndex="-1">
        {note && (
          <div className="message" role="alert" tabIndex="-1" ref={errorRef}>
            <span>{note}</span>
            {result && (
              <span className="fine">
                The previous comparison is still shown below.
              </span>
            )}
          </div>
        )}
        <div className="planner-spread">
          <div className="trip-workspace" ref={workspaceRef}>
            {!result && (
              <TripForm
                {...{ query, pick, choices, departure, load, spacing, busy }}
                onQuery={changeQuery}
                onPick={(index, value) => patch(setPick, index, value)}
                onSwap={swapLocations}
                onDeparture={setDeparture}
                onLoad={setLoad}
                onSpacing={setSpacing}
                sample={sample}
                onExample={chooseExample}
                onSubmit={(event) =>
                  submit(
                    event,
                    Boolean(sample),
                    sample === "example" ? null : sample,
                  )
                }
              />
            )}
            {result?.coverageNote && (
              <div className="message" role="status">
                <strong>Forecast window notice.</strong>
                <span>{result.coverageNote}</span>
              </div>
            )}
            {result && (
              <div
                className="results planner-panel"
                aria-label="Latest completed comparison"
              >
                <div className="comparison-header">
                  <h1
                    className="planner-title"
                    tabIndex="-1"
                    ref={outcomeTitle}
                  >
                    <span className="planner-mark">
                      <PlannerIcon name="route" />
                    </span>
                    Route options
                  </h1>
                  <span className="sr-only" role="status">
                    {result.recommended
                      ? `Route ${result.recommended} recommended`
                      : ""}
                  </span>
                  <div className="trip-actions">
                    <button
                      type="button"
                      onClick={() => {
                        setResult(null);
                        setCells([]);

                        setNote("");
                        requestAnimationFrame(() =>
                          document.getElementById("place-0")?.focus(),
                        );
                      }}
                    >
                      Edit trip
                    </button>
                  </div>
                </div>
                {!result.recommended && (
                  <p className="comparison-notice" role="status">
                    {result.leastBad
                      ? "No safe route at this departure time"
                      : "Forecast coverage is incomplete."}
                  </p>
                )}
                <RouteComparison
                  key={
                    result.departure +
                    result.origin +
                    result.load +
                    result.spacing
                  }
                  {...{ result, selected }}
                  onSelect={setSelected}
                />
                <details className="comparison-settings">
                  <summary>Trip details</summary>
                  <p>
                    Depart {time(result.departure, result.zone)} ·{" "}
                    {result.load.toLocaleString()} lb load
                  </p>{" "}
                  <label>
                    Checkpoint spacing
                    <select
                      aria-label="Checkpoint spacing"
                      value={spacing ?? ""}
                      disabled={busy}
                      onChange={(e) => {
                        const value = Number(e.target.value) || null;
                        setSpacing(value);
                        submit(null, result.demo, result.scenario, {
                          spacing: value,
                        });
                      }}
                    >
                      <option value="">Auto</option>
                      {[10, 25, 50].map((n) => (
                        <option key={n} value={n}>
                          {n} mi
                        </option>
                      ))}
                    </select>
                  </label>
                  <button type="button" onClick={() => window.print()}>
                    Print
                  </button>
                </details>
              </div>
            )}
          </div>
          {
            <section
              className="map-panel planner-panel"
              aria-labelledby="map-title"
              aria-busy={busy}
            >
              <div className="map-heading">
                <h2
                  className="planner-title"
                  id="map-title"
                  ref={mapTitle}
                  tabIndex="-1"
                >
                  <span className="planner-mark">
                    <PlannerIcon name="map" />
                  </span>
                  <span>
                    {result
                      ? `${result.origin} → ${result.destination}`
                      : "Route map"}
                  </span>
                </h2>
                {result && (
                  <span className="forecast-source">
                    {result.demo
                      ? result.scenario
                        ? result.scenario === "closure"
                          ? "Closure replay · April 2024"
                          : "Storm replay · April 2024"
                        : "Simulated data"
                      : "Live forecast"}
                  </span>
                )}
              </div>
              <div className="map-frame">
                <MapView
                  {...{ result, selected, hour, heat, cells }}
                  time={(value) => time(value, result.zone)}
                  onSelect={setSelected}
                />
                {busy && (
                  <div className="map-loading" role="status">
                    <span className="spinner" aria-hidden="true" />
                    <strong>
                      {waking ? "Still preparing your routes…" : progress}
                    </strong>
                  </div>
                )}
                {result && (
                  <div className="map-key">
                    {result.routes.map((route) => (
                      <button
                        type="button"
                        key={route.id}
                        aria-pressed={selected === route.id}
                        onClick={() => setSelected(route.id)}
                      >
                        Route {route.id}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {result && (
                <ForecastControls
                  {...{ result, selected, hour, heat, cells, heatStatus }}
                  onHour={setHour}
                  onHeat={setHeat}
                />
              )}
            </section>
          }
        </div>
        <MethodGuide rulesRef={rulesRef} />
        <footer>
          <p className="planning-note">
            Check truck restrictions and current road conditions before
            departure.
          </p>
          <span>
            Routes by{" "}
            <a
              href="https://project-osrm.org/"
              target="_blank"
              rel="noreferrer"
            >
              OSRM
            </a>{" "}
            /{" "}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
            >
              OpenStreetMap
            </a>
            <span className="footer-divider">·</span>Weather by{" "}
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              Open-Meteo
            </a>
          </span>
        </footer>
      </main>
    </>
  );
}

createRoot(document.getElementById("root")).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
