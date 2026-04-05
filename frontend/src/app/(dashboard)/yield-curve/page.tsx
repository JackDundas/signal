"use client"

import { useEffect, useState } from "react"
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine, Area, AreaChart, ComposedChart, Bar,
} from "recharts"
import { TrendingDown, TrendingUp, AlertTriangle, CheckCircle, RefreshCw } from "lucide-react"
import { cn } from "@/lib/utils"
import api from "@/lib/api"

interface CurvePoint {
  maturity: string
  years: number
  yield: number
  interpolated?: boolean
}

interface SpreadPoint {
  date: string
  spread: number
  y10: number
  y3m: number
}

interface YieldCurveData {
  curve: CurvePoint[]
  raw: Record<string, number | null>
  spreads: Record<string, number>
  inverted: boolean
  spread_history: SpreadPoint[]
  as_of: string
}

export default function YieldCurvePage() {
  const [data, setData] = useState<YieldCurveData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.get("/risk/yield-curve")
      setData(res.data)
    } catch {
      setError("Failed to load yield curve data")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const spread3m10y = data?.spreads["3M_10Y"]
  const inverted = data?.inverted ?? false

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Yield Curve</h1>
          <p className="text-sm text-slate-500 mt-0.5">US Treasury term structure · Inversion & spread monitor</p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="flex items-center gap-2 px-3 py-2 text-sm border border-border rounded-lg hover:bg-secondary transition-colors"
        >
          <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
          Refresh
        </button>
      </div>

      {/* Inversion Banner */}
      {!loading && data && (
        <div className={cn(
          "flex items-center gap-3 px-4 py-3 rounded-xl border",
          inverted
            ? "bg-red-50 border-red-200 text-red-800"
            : "bg-green-50 border-green-200 text-green-800"
        )}>
          {inverted
            ? <AlertTriangle className="w-5 h-5 flex-shrink-0" />
            : <CheckCircle className="w-5 h-5 flex-shrink-0" />}
          <div>
            <span className="font-semibold">
              {inverted ? "Yield Curve Inverted" : "Yield Curve Normal"}
            </span>
            <span className="ml-2 text-sm">
              {inverted
                ? `3M–10Y spread is ${spread3m10y?.toFixed(2)}% — short rates exceed long rates, a classic recession signal.`
                : `3M–10Y spread is +${spread3m10y?.toFixed(2)}% — long rates above short rates; curve is upward sloping.`}
            </span>
          </div>
        </div>
      )}

      {/* Spread Cards */}
      {!loading && data && (
        <div className="grid grid-cols-3 gap-4">
          {[
            { key: "3M_10Y", label: "3M – 10Y Spread", desc: "Primary inversion indicator" },
            { key: "5Y_10Y", label: "5Y – 10Y Spread", desc: "Mid-curve steepness" },
            { key: "10Y_30Y", label: "10Y – 30Y Spread", desc: "Long-end steepness" },
          ].map(({ key, label, desc }) => {
            const val = data.spreads[key]
            const neg = (val ?? 0) < 0
            return (
              <div key={key} className="bg-white border border-border rounded-xl card-shadow p-4">
                <p className="text-xs text-slate-500">{desc}</p>
                <p className="text-sm font-medium text-slate-700 mt-0.5">{label}</p>
                <p className={cn("text-2xl font-bold mt-2", neg ? "text-red-600" : "text-green-600")}>
                  {val != null ? `${val > 0 ? "+" : ""}${val.toFixed(2)}%` : "—"}
                </p>
                <div className="flex items-center gap-1 mt-1">
                  {neg
                    ? <TrendingDown className="w-3 h-3 text-red-600" />
                    : <TrendingUp className="w-3 h-3 text-green-600" />}
                  <span className={cn("text-xs", neg ? "text-red-600" : "text-green-600")}>
                    {neg ? "Inverted" : "Normal"}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Yield Curve Shape */}
      <div className="bg-white border border-border rounded-xl card-shadow p-5">
        <h2 className="text-base font-semibold text-slate-900 mb-4">Current Yield Curve</h2>
        {loading ? (
          <div className="h-56 bg-secondary/40 rounded-lg animate-pulse" />
        ) : error ? (
          <p className="text-red-600 text-sm">{error}</p>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <ComposedChart data={data?.curve} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis
                dataKey="maturity"
                tick={{ fontSize: 11, fill: "#64748b" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "#64748b" }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `${v}%`}
                domain={["auto", "auto"]}
              />
              <Tooltip
                formatter={(v: number) => [`${v.toFixed(3)}%`, "Yield"]}
                contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e2e8f0" }}
              />
              <Area
                type="monotone"
                dataKey="yield"
                fill="#eff6ff"
                stroke="#2563eb"
                strokeWidth={2.5}
                dot={(props) => {
                  const { cx, cy, payload } = props
                  return (
                    <circle
                      key={payload.maturity}
                      cx={cx} cy={cy} r={4}
                      fill={payload.interpolated ? "#93c5fd" : "#2563eb"}
                      stroke="white"
                      strokeWidth={1.5}
                    />
                  )
                }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        )}
        {data && (
          <p className="text-xs text-slate-400 mt-2">
            Solid dots = live data · Hollow dots = interpolated ·
            As of {new Date(data.as_of).toLocaleTimeString()}
          </p>
        )}
      </div>

      {/* Historical Spread Chart */}
      <div className="bg-white border border-border rounded-xl card-shadow p-5">
        <h2 className="text-base font-semibold text-slate-900 mb-1">3M–10Y Spread · 1 Year</h2>
        <p className="text-xs text-slate-500 mb-4">Below zero = inverted curve (shaded red)</p>
        {loading ? (
          <div className="h-56 bg-secondary/40 rounded-lg animate-pulse" />
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart
              data={data?.spread_history}
              margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="spreadGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#2563eb" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="spreadGradNeg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#dc2626" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#dc2626" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10, fill: "#94a3b8" }}
                axisLine={false}
                tickLine={false}
                interval={30}
                tickFormatter={(d) => new Date(d).toLocaleDateString("en", { month: "short" })}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "#64748b" }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `${v > 0 ? "+" : ""}${v.toFixed(1)}%`}
              />
              <Tooltip
                formatter={(v: number) => [`${v.toFixed(3)}%`, "Spread"]}
                labelFormatter={(l) => new Date(l).toLocaleDateString()}
                contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e2e8f0" }}
              />
              <ReferenceLine y={0} stroke="#dc2626" strokeDasharray="4 2" strokeWidth={1.5} />
              <Area
                type="monotone"
                dataKey="spread"
                stroke="#2563eb"
                strokeWidth={2}
                fill="url(#spreadGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Live Yield Table */}
      {data && (
        <div className="bg-white border border-border rounded-xl card-shadow p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Full Curve — All Maturities</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-slate-500 border-b border-border">
                  <th className="text-left pb-2 font-medium">Maturity</th>
                  <th className="text-right pb-2 font-medium">Yield</th>
                  <th className="text-right pb-2 font-medium">Source</th>
                </tr>
              </thead>
              <tbody>
                {data.curve.map((pt) => (
                  <tr key={pt.maturity} className="border-b border-border/50 hover:bg-secondary/30">
                    <td className="py-2 font-medium text-slate-900">{pt.maturity}</td>
                    <td className="py-2 text-right font-mono text-slate-800">{pt.yield.toFixed(3)}%</td>
                    <td className="py-2 text-right text-slate-400 text-xs">
                      {pt.interpolated ? "interpolated" : "live"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
