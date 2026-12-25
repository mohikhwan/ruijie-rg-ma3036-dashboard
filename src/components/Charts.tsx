import React from 'react'

interface SparklineProps {
  values: number[]
  color?: string
  height?: number
  max?: number
  min?: number
  fillOpacity?: number
}

export const Sparkline: React.FC<SparklineProps> = ({
  values,
  color = '#0ea5e9',
  height = 44,
  max,
  min = 0,
  fillOpacity = 0.16,
}) => {
  const safeValues = values.length > 1 ? values : [0, ...values, 0]
  const width = 200
  const peak = max !== undefined ? max : Math.max(...safeValues, 1)
  const floor = Math.min(min, ...safeValues)
  const range = Math.max(peak - floor, 1)
  const padY = 4

  const points = safeValues.map((val, idx) => {
    const x = (idx / (safeValues.length - 1)) * width
    const y = height - padY - ((val - floor) / range) * (height - padY * 2)
    return { x, y }
  })

  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ')

  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`
  const gradId = `spark-${color.replace(/[^a-zA-Z0-9]/g, '')}-${height}`

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full overflow-visible"
      style={{ height }}
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={fillOpacity} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      {points.length > 0 && (
        <circle
          cx={points[points.length - 1].x}
          cy={points[points.length - 1].y}
          r="3"
          fill={color}
        />
      )}
    </svg>
  )
}

interface DualAreaChartProps {
  rxValues: number[]
  txValues: number[]
  height?: number
}

export const DualThroughputChart: React.FC<DualAreaChartProps> = ({
  rxValues,
  txValues,
  height = 128,
}) => {
  const count = Math.max(rxValues.length, txValues.length, 2)
  const rx = rxValues.length > 1 ? rxValues : [0, 0]
  const tx = txValues.length > 1 ? txValues : [0, 0]
  const width = 460
  const maxVal = Math.max(...rx, ...tx, 10) * 1.15
  const padY = 8

  const buildPath = (arr: number[]) => {
    const pts = arr.map((v, i) => {
      const x = (i / Math.max(count - 1, 1)) * width
      const y = height - padY - (v / maxVal) * (height - padY * 2)
      return { x, y }
    })
    const line = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ')
    const area = `${line} L ${width} ${height} L 0 ${height} Z`
    return { line, area }
  }

  const rxPaths = buildPath(rx)
  const txPaths = buildPath(tx)

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full overflow-visible"
      style={{ height }}
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="rxGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.26" />
          <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="txGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6366f1" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((ratio) => (
        <line
          key={ratio}
          x1={0}
          x2={width}
          y1={height * ratio}
          y2={height * ratio}
          stroke="currentColor"
          strokeOpacity="0.07"
          strokeDasharray="4 4"
        />
      ))}
      <path d={rxPaths.area} fill="url(#rxGrad)" />
      <path d={txPaths.area} fill="url(#txGrad)" />
      <path
        d={rxPaths.line}
        fill="none"
        stroke="#0ea5e9"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={txPaths.line}
        fill="none"
        stroke="#6366f1"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

interface RingGaugeProps {
  percent: number
  size?: number
  strokeWidth?: number
  color?: string
  label?: string
  sublabel?: string
}

export const RingGauge: React.FC<RingGaugeProps> = ({
  percent,
  size = 68,
  strokeWidth = 6,
  color = '#0ea5e9',
  label,
  sublabel,
}) => {
  const clamped = Math.max(0, Math.min(100, percent))
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (clamped / 100) * circumference

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.09"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 450ms ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
        <span className="font-mono-tabular text-xs font-semibold text-slate-900 dark:text-white">
          {label ?? `${Math.round(clamped)}%`}
        </span>
        {sublabel && (
          <span className="mt-0.5 text-[9px] font-medium text-slate-400 dark:text-slate-500">
            {sublabel}
          </span>
        )}
      </div>
    </div>
  )
}
