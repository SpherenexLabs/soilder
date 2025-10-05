// Dashboard.jsx — live cards + table + charts (rolling history)
// Path watched: /21_KS5282_Soldier/1_Sensor_Data

import React, { useEffect, useMemo, useState } from "react";
import "./App.css";
import { initializeApp, getApps, getApp } from "firebase/app";
import { getDatabase, ref, onValue, off } from "firebase/database";

// Charts
import {
  Chart as ChartJS,
  TimeScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Title,
} from "chart.js";
import "chartjs-adapter-date-fns";
import { Line } from "react-chartjs-2";
ChartJS.register(TimeScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Title);

// Your Firebase config
const firebaseConfig = {
  apiKey: "AIzaSyBzXzocbdytn4N8vLrT-V2JYZ8pgqWrbC0",
  authDomain: "self-balancing-7a9fe.firebaseapp.com",
  databaseURL: "https://self-balancing-7a9fe-default-rtdb.firebaseio.com",
  projectId: "self-balancing-7a9fe",
  storageBucket: "self-balancing-7a9fe.firebasestorage.app",
  messagingSenderId: "1044959372723",
  appId: "1:1044959372723:web:7e1f73307107cf91ba97c6",
  measurementId: "G-357J7ZXYED",
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const db = getDatabase(app);

const DEFAULT_PATH = "/21_KS5282_Soldier/1_Sensor_Data";
const MAX_POINTS = 100;

// -------- helpers --------
const isPureNumber = (v) => {
  if (typeof v === "number") return true;
  if (typeof v !== "string") return false;
  return /^-?\d+(?:\.\d+)?$/.test(v.trim());
};
const asFloat = (v) => (typeof v === "number" ? v : parseFloat(v));
const pickFirst = (obj, regex) => {
  if (!obj) return undefined;
  const k = Object.keys(obj).find((key) => regex.test(key));
  return k ? obj[k] : undefined;
};
const parseBP = (obj) => {
  const raw = pickFirst(obj, /bp/i);
  if (!raw) return { sys: null, dia: null, raw: null };
  const m = String(raw).match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
  return m ? { sys: parseFloat(m[1]), dia: parseFloat(m[2]), raw } : { sys: null, dia: null, raw };
};
const unitFor = (key) => {
  if (/spo2/i.test(key)) return "%";
  if (/hum/i.test(key)) return "%";
  if (/temp|temperature/i.test(key)) return "°C";
  if (/^(\d+_)?hr$|heart/i.test(key)) return "bpm";
  return "";
};

// Reusable chart component with visible lines
function SensorChart({ title, points, yUnit, height = 220 }) {
  // points: [{t: Date, v: number}] or multi-series: [{label, points:[{t,v}]}]
  const isMulti = Array.isArray(points) && points.length && points[0].points;

  // Define vibrant colors for dark backgrounds
  const vibrantColors = [
    '#64ffda', // Bright cyan
    '#bb86fc', // Bright purple
    '#cf6679', // Coral pink
    '#03dac6', // Teal
    '#ffc107', // Yellow
    '#4caf50', // Green
    '#ff9800', // Orange
    '#e91e63'  // Pink
  ];

  // Get chart-specific color based on title
  const getChartColor = (chartTitle) => {
    if (/heart|hr/i.test(chartTitle)) return '#cf6679'; // Coral for heart rate
    if (/spo2/i.test(chartTitle)) return '#64ffda'; // Cyan for SpO2
    if (/temp/i.test(chartTitle)) return '#ffc107'; // Yellow for temperature
    if (/hum/i.test(chartTitle)) return '#03dac6'; // Teal for humidity
    if (/blood|bp/i.test(chartTitle)) return '#bb86fc'; // Purple for BP
    return '#64ffda'; // Default cyan
  };

  const data = isMulti
    ? {
        datasets: points.map((s, index) => ({
          label: s.label,
          data: s.points.map((p) => ({ x: p.t, y: p.v })),
          tension: 0.3,
          pointRadius: 3,
          pointHoverRadius: 8,
          borderWidth: 3,
          borderColor: vibrantColors[index % vibrantColors.length],
          backgroundColor: vibrantColors[index % vibrantColors.length] + '30', // Add transparency
          pointBackgroundColor: vibrantColors[index % vibrantColors.length],
          pointBorderColor: '#ffffff',
          pointBorderWidth: 2,
          fill: false,
          hoverBorderWidth: 4
        })),
      }
    : {
        datasets: [
          {
            label: title,
            data: points.map((p) => ({ x: p.t, y: p.v })),
            tension: 0.3,
            pointRadius: 3,
            pointHoverRadius: 8,
            borderWidth: 3,
            borderColor: getChartColor(title),
            backgroundColor: getChartColor(title) + '30', // Transparent background
            pointBackgroundColor: getChartColor(title),
            pointBorderColor: '#ffffff',
            pointBorderWidth: 2,
            fill: false,
            hoverBorderWidth: 4
          },
        ],
      };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { 
      mode: "nearest", 
      intersect: false,
      axis: 'x'
    },
    plugins: {
      legend: { 
        display: isMulti,
        labels: {
          color: '#64ffda', // Bright cyan for legend text
          font: {
            size: 12,
            weight: '600'
          },
          usePointStyle: true,
          pointStyle: 'circle',
          padding: 15
        }
      },
      title: { 
        display: true, 
        text: title,
        color: '#64ffda', // Bright cyan for title
        font: {
          size: 16,
          weight: '700'
        },
        padding: {
          top: 10,
          bottom: 20
        }
      },
      tooltip: {
        backgroundColor: 'rgba(15, 15, 35, 0.95)',
        titleColor: '#64ffda',
        bodyColor: '#e2e8f0',
        borderColor: '#64ffda',
        borderWidth: 2,
        cornerRadius: 8,
        displayColors: true,
        callbacks: yUnit
          ? {
              label: (ctx) => {
                const v = ctx.parsed.y;
                return `${ctx.dataset.label || title}: ${v}${yUnit}`;
              },
            }
          : {},
      },
    },
    scales: {
      x: {
        type: "time",
        time: { 
          tooltipFormat: "Pp",
          displayFormats: {
            hour: 'HH:mm',
            minute: 'HH:mm',
            second: 'HH:mm:ss'
          }
        },
        grid: { 
          display: true,
          color: 'rgba(100, 255, 218, 0.2)', // Visible cyan grid lines
          lineWidth: 1
        },
        ticks: { 
          autoSkip: true, 
          maxTicksLimit: 6,
          color: '#64ffda', // Bright cyan for x-axis labels
          font: {
            size: 11,
            weight: '500'
          }
        },
        border: {
          color: 'rgba(100, 255, 218, 0.4)',
          width: 2
        }
      },
      y: {
        grid: { 
          color: "rgba(100, 255, 218, 0.15)", // Subtle cyan grid lines
          lineWidth: 1
        },
        ticks: {
          color: '#64ffda', // Bright cyan for y-axis labels
          font: {
            size: 11,
            weight: '500'
          },
          callback: (val) => (yUnit ? `${val}${yUnit}` : val),
        },
        border: {
          color: 'rgba(100, 255, 218, 0.4)',
          width: 2
        }
      },
    },
    elements: {
      point: {
        hoverBorderWidth: 3,
        hoverRadius: 8
      },
      line: {
        borderJoinStyle: 'round',
        borderCapStyle: 'round'
      }
    },
    animation: {
      duration: 1000,
      easing: 'easeInOutQuart'
    }
  };

  return (
    <div className="chart-card" style={{ height }}>
      <Line options={options} data={data} />
    </div>
  );
}

export default function Dashboard({ path = DEFAULT_PATH }) {
  const [data, setData] = useState(null);
  const [connected, setConnected] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [loading, setLoading] = useState(true);
  const [history, setHistory] = useState([]); // [{t, hr, spo2, temp, hum, sys, dia}]

  // connection indicator
  useEffect(() => {
    const cRef = ref(db, ".info/connected");
    const unsub = onValue(cRef, (snap) => setConnected(!!snap.val()));
    return () => off(cRef);
  }, []);

  // subscribe to data node
  useEffect(() => {
    setLoading(true);
    const dRef = ref(db, path);
    const unsub = onValue(
      dRef,
      (snap) => {
        const obj = snap.val() ?? {};
        setData(obj);
        setLastUpdated(new Date());

        // extract current values
        const t = new Date();
        const hrRaw = pickFirst(obj, /(hr|heart)/i);
        const spo2Raw = pickFirst(obj, /spo2/i);
        const tempRaw = pickFirst(obj, /(temp|temperature)/i);
        const humRaw = pickFirst(obj, /(hum|humidity)/i);
        const bp = parseBP(obj);

        const sample = {
          t,
          hr: isPureNumber(hrRaw) ? asFloat(hrRaw) : null,
          spo2: isPureNumber(spo2Raw) ? asFloat(spo2Raw) : null,
          temp: isPureNumber(tempRaw) ? asFloat(tempRaw) : null,
          hum: isPureNumber(humRaw) ? asFloat(humRaw) : null,
          sys: bp.sys,
          dia: bp.dia,
        };

        setHistory((prev) => {
          const next = [...prev, sample].slice(-MAX_POINTS);
          return next;
        });

        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => off(dRef);
  }, [path]);

  // entries for table + cards
  const entries = useMemo(() => {
    if (!data || typeof data !== "object") return [];
    return Object.entries(data);
  }, [data]);

  const numericCards = useMemo(() => {
    return entries.filter(([, v]) => isPureNumber(v)).slice(0, 8);
  }, [entries]);

  const bpCard = useMemo(() => {
    const bp = parseBP(data || {});
    return bp.sys && bp.dia ? { key: Object.keys(data || {}).find((k) => /bp/i.test(k)) || "BP", ...bp } : null;
  }, [data]);

  // ---- chart series from history ----
  const hrSeries = history.filter((h) => h.hr != null).map((h) => ({ t: h.t, v: h.hr }));
  const spo2Series = history.filter((h) => h.spo2 != null).map((h) => ({ t: h.t, v: h.spo2 }));
  const tempSeries = history.filter((h) => h.temp != null).map((h) => ({ t: h.t, v: h.temp }));
  const humSeries = history.filter((h) => h.hum != null).map((h) => ({ t: h.t, v: h.hum }));
  const bpSeries = [
    { label: "SYS", points: history.filter((h) => h.sys != null).map((h) => ({ t: h.t, v: h.sys })) },
    { label: "DIA", points: history.filter((h) => h.dia != null).map((h) => ({ t: h.t, v: h.dia })) },
  ];

  return (
    <div className="dash-wrap">
      <header className="dash-header">
        <div className="brand">
          <span className={`dot ${connected ? "ok" : "bad"}`} />
          <h1>Soldier Sensor Dashboard</h1>
        </div>

        {/* Simplified header with only Last Update - DB Path removed */}
        <div className="meta">
          <div className="meta-item">
            <label>Last Update</label>
            <span>{lastUpdated ? lastUpdated.toLocaleString() : "—"}</span>
          </div>
        </div>
      </header>

      {loading ? (
        <div className="panel loading">Loading data…</div>
      ) : !data ? (
        <div className="panel empty">No data at this path.</div>
      ) : (
        <>
          {(numericCards.length > 0 || bpCard) && (
            <section className="cards">
              {numericCards.map(([k, v]) => {
                const n = asFloat(v);
                const unit = unitFor(k);
                const displayed = Number.isInteger(n) ? n : Number.isNaN(n) ? "—" : n.toFixed(1);
                return (
                  <article key={k} className="card">
                    <h3>{k}</h3>
                    <div className="value">
                      {displayed}
                      {unit && <span className="unit">{unit}</span>}
                    </div>
                  </article>
                );
              })}
              {bpCard && (
                <article key={bpCard.key} className="card">
                  <h3>{bpCard.key}</h3>
                  <div className="value">
                    {bpCard.sys}
                    <span className="unit">SYS</span>
                    <div className="sub">
                      {bpCard.dia}
                      <span className="unit">DIA</span>
                    </div>
                  </div>
                </article>
              )}
            </section>
          )}

          {/* Charts */}
          <section className="panel">
            <h2>Live Charts</h2>
            <div className="charts">
              {hrSeries.length > 0 && (
                <SensorChart title="Heart Rate" points={hrSeries} yUnit=" bpm" />
              )}
              {spo2Series.length > 0 && (
                <SensorChart title="SpO2" points={spo2Series} yUnit=" %" />
              )}
              {tempSeries.length > 0 && (
                <SensorChart title="Temperature" points={tempSeries} yUnit=" °C" />
              )}
              {humSeries.length > 0 && (
                <SensorChart title="Humidity" points={humSeries} yUnit=" %" />
              )}
              {(bpSeries[0].points.length > 0 || bpSeries[1].points.length > 0) && (
                <SensorChart title="Blood Pressure" points={bpSeries} />
              )}
            </div>
          </section>

          {/* Table Only */}
          <section className="panel">
            <h2>All Fields</h2>
            <div className="table-wrap">
              <table className="kv">
                <thead>
                  <tr>
                    <th style={{ width: "30%" }}>Key</th>
                    <th>Value</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map(([k, v]) => (
                    <tr key={k}>
                      <td className="key">{k}</td>
                      <td className="val">
                        {typeof v === "object" ? (
                          <pre className="json">{JSON.stringify(v, null, 2)}</pre>
                        ) : (
                          String(v)
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
