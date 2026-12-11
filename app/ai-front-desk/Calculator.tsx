"use client";

import { useMemo, useState } from "react";
import Icon from "./Icon";
import s from "./ai-front-desk.module.css";
import { PLANS, money } from "./plans";

const WEEKS_PER_MONTH = 4.33;

const PRESETS = {
  clinic: { label: "Clinic", calls: 60, missed: 25, leads: 40, book: 35, value: 250 },
  trades: { label: "Trades", calls: 40, missed: 35, leads: 60, book: 30, value: 600 },
  local: { label: "Other local business", calls: 50, missed: 30, leads: 50, book: 30, value: 200 }
} as const;

type Key = keyof typeof PRESETS;
type Vals = { calls: number; missed: number; leads: number; book: number; value: number };

function Slider({
  label, hint, value, min, max, step = 1, suffix = "", prefix = "", onChange, className = ""
}: {
  label: string; hint?: string; value: number; min: number; max: number; step?: number; suffix?: string; prefix?: string; onChange: (n: number) => void; className?: string;
}) {
  return (
    <label className={`${s.slider} ${className}`}>
      <span className={s.sliderTop}>
        <span>{label}</span>
        <span className={s.sliderVal}>{prefix}{value.toLocaleString("en-CA")}{suffix}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
      {hint && <span className={s.hint}>{hint}</span>}
    </label>
  );
}

export default function Calculator() {
  const [preset, setPreset] = useState<Key>("trades");
  const [v, setV] = useState<Vals>({ calls: 40, missed: 35, leads: 60, book: 30, value: 600 });
  const [capture, setCapture] = useState(50);

  const set = (k: keyof Vals) => (n: number) => setV((prev) => ({ ...prev, [k]: n }));

  const r = useMemo(() => {
    const missedCalls = v.calls * WEEKS_PER_MONTH * (v.missed / 100);
    const lostCustomers = missedCalls * (v.leads / 100) * (v.book / 100);
    const lostRevenue = lostCustomers * v.value;
    return { missedCalls, lostCustomers, lostRevenue, recovered: lostRevenue * (capture / 100) };
  }, [v, capture]);

  const starterBE = Math.max(1, Math.ceil(PLANS.starter.monthly / v.value));
  const proBE = Math.max(1, Math.ceil(PLANS.pro.monthly / v.value));

  function choose(k: Key) {
    const { calls, missed, leads, book, value } = PRESETS[k];
    setPreset(k);
    setV({ calls, missed, leads, book, value });
  }

  return (
    <div className={s.calc}>
      <div className={`${s.card} ${s.pad}`}>
        <div className={s.presets} role="group" aria-label="Start from an example">
          <span>Start from an example:</span>
          {(Object.keys(PRESETS) as Key[]).map((k) => (
            <button key={k} type="button" aria-pressed={preset === k} onClick={() => choose(k)} className={`${s.chip} ${preset === k ? s.chipOn : ""}`}>
              {PRESETS[k].label}
            </button>
          ))}
        </div>
        <p className={s.hint}>Example values only. Replace them with your own numbers; your phone or call log will have them.</p>
        <div className={s.sliders}>
          <Slider label="Calls you get per week" value={v.calls} min={5} max={300} step={5} onChange={set("calls")} />
          <Slider label="Share that go unanswered" hint="Busy, with a customer, after hours, on a job site." value={v.missed} min={5} max={80} suffix="%" onChange={set("missed")} />
          <Slider label="Missed calls from new customers" hint="Not suppliers, spam or existing clients." value={v.leads} min={10} max={100} step={5} suffix="%" onChange={set("leads")} />
          <Slider label="New callers who would have booked" hint="Your usual close or booking rate." value={v.book} min={5} max={90} step={5} suffix="%" onChange={set("book")} />
          <Slider className={s.span2} label="Average value of a new customer" hint="Revenue from a typical first job or visit (or first-year value, if you prefer)." value={v.value} min={50} max={5000} step={25} prefix="$" onChange={set("value")} />
        </div>
      </div>

      <div className={`${s.card} ${s.pad} ${s.result}`}>
        <div>
          <p className={s.resultLabel}>Estimated cost of missed calls</p>
          <p className={s.resultBig} aria-live="polite">
            {money(Math.round(r.lostRevenue / 10) * 10)} <small>/month</small>
          </p>
          <p className={s.resultSub}>
            About {Math.round(r.missedCalls)} missed calls a month, roughly {r.lostCustomers.toFixed(1)} customers you didn’t get to serve.
          </p>
          <div className={s.divider}>
            <Slider label="Share an AI Front Desk recovers" hint="Our assumption, not a guarantee. Not every caller will book, and results vary by business." value={capture} min={10} max={90} step={5} suffix="%" onChange={setCapture} />
            <p className={s.resultSub}>Estimated revenue recovered</p>
            <p className={s.recovered}>{money(Math.round(r.recovered / 10) * 10)}/mo</p>
          </div>
        </div>
        <div className={s.breakeven}>
          <b>Break-even check:</b> at {money(v.value)} per customer, Starter ({money(PLANS.starter.monthly)}/mo) pays for itself with about <b>{starterBE}</b> extra customer{starterBE > 1 ? "s" : ""} a month, and Pro ({money(PLANS.pro.monthly)}/mo) with about <b>{proBE}</b>. Setup fees are one-time.
          <a href="#demo" className={s.btn}>Get a free demo <Icon name="arrow" size={18} /></a>
        </div>
      </div>
      <p className={s.hint} style={{ gridColumn: "1 / -1" }}>
        This calculator is an estimate based on the numbers you enter and the assumptions shown. It is not a forecast or guarantee of results.
      </p>
    </div>
  );
}
