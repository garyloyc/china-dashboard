import { useState } from 'react'
import { billion } from './cnh.ts'

export type IssueSlice = { count: number; issued: number }
export type IssueYear = { year: number; issues: number; issued: number; tenors: Record<string, IssueSlice> }
export type IssueMonth = { month: string; issued: number; tenors: Record<string, IssueSlice> }
export type CouponYear = {
  year: number
  min: number
  max: number
  weighted: number
  weightedExZero: number
  bands: Record<string, number>
}
export type IssuerTotal = { name: string; issues: number; issued: number; years: Record<string, number> }
export type IssueBook = {
  asOf: string
  years: IssueYear[]
  months: IssueMonth[]
  coupons: CouponYear[]
  issuers: IssuerTotal[]
}

export const ISSUE_TENORS = [
  { key: 'y1', label: '1 year or below', color: '#8d907f' },
  { key: 'y3', label: 'Over 1y to 3y', color: '#c6a15a' },
  { key: 'y5', label: 'Over 3y to 5y', color: '#e4d2a4' },
  { key: 'y7', label: 'Over 5y to 7y', color: '#7dba6a' },
  { key: 'y10', label: 'Over 7y to 10y', color: '#6a9eae' },
  { key: 'y15', label: '10y to 15y', color: '#d08a55' },
  { key: 'y15p', label: 'Over 15y', color: '#e07a62' },
  { key: 'perp', label: 'Perpetual', color: '#c4b6a0' },
  { key: 'nodate', label: 'Dates not returned', color: '#5e6554' },
] as const

const COUPON_BANDS = [
  { key: 'zero', label: 'Zero', color: '#8d907f' },
  { key: 'to2', label: 'Above 0 to 2%', color: '#e4d2a4' },
  { key: 'to3', label: 'Above 2 to 3%', color: '#c6a15a' },
  { key: 'to4', label: 'Above 3 to 4%', color: '#d08a55' },
  { key: 'to6', label: 'Above 4 to 6%', color: '#e07a62' },
  { key: 'above6', label: 'Above 6%', color: '#8d3d32' },
] as const

const DATED = ISSUE_TENORS.filter((tenor) => tenor.key !== 'nodate')

function couponPct(value: number) {
  return `${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
}

export async function loadIssueHistory(): Promise<IssueBook> {
  const response = await fetch(`${import.meta.env.BASE_URL}cnh-issuance.json`)
  if (!response.ok) throw new Error(`Issuance file ${response.status}`)
  return (await response.json()) as IssueBook
}

function datedIssued(year: IssueYear) {
  return year.issued - (year.tenors.nodate?.issued ?? 0)
}

export function IssueHistory({ book, error }: { book: IssueBook | null; error: string | null }) {
  const [selected, setSelected] = useState<number | null>(null)
  const active = book?.years.find((year) => year.year === selected) ?? null
  const tenors = ISSUE_TENORS.filter(
    (tenor) => tenor.key !== 'nodate' || book?.years.some((year) => (year.tenors.nodate?.issued ?? 0) > 0),
  )

  return (
    <>
    <section className="panel">
      <div className="panel-head">
        <div>
          <p>2022–2026, including matured bonds</p>
          <h2>CNH new issues</h2>
        </div>
        <p className="unit">Bloomberg CNY files · issue size, RMB billion</p>
      </div>
      <p className="unit">
        Every new issue in the supplied files, whether or not it is still outstanding. Tenor is the maturity date minus
        the pricing date. The CMU chart above only keeps bonds still lodged, so expired issues are absent there.
        {book && book.years.some((year) => (year.tenors.nodate?.issued ?? 0) > 0)
          ? ' Rows where Bloomberg did not return a pricing date stay in the year total and are marked “Dates not returned”.'
          : ''}
      </p>
      {error && <p className="error">{error}</p>}
      {book ? (
        <>
          <YearSizeChart years={book.years} tenors={tenors} selected={selected} onSelect={setSelected} />
          <ul className="legend">
            {tenors.map((tenor) => (
              <li key={tenor.key}>
                <i style={{ background: tenor.color }} />
                {tenor.label}
              </li>
            ))}
          </ul>
          <p className="year-readout">
            {active
              ? `${active.year}: ${active.issues.toLocaleString('en-US')} issues, RMB ${billion(active.issued)} bn issued.`
              : 'Select a year to read its total. The bars compare issue size.'}
          </p>
          <div className="panel-head">
            <div>
              <p>Share of issue size, where dates were returned</p>
              <h2>Tenor mix</h2>
            </div>
          </div>
          <ShareChart years={book.years} selected={selected} onSelect={setSelected} />
          <div className="issue-scroll">
            <table>
              <thead>
                <tr>
                  <th>Year</th>
                  <th>Issues</th>
                  <th>Total</th>
                  {tenors.map((tenor) => (
                    <th key={tenor.key}>{tenor.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {book.years.map((year) => (
                  <tr key={year.year} className={selected === year.year ? 'is-selected' : undefined} onClick={() => setSelected(year.year)}>
                    <th scope="row">{year.year}</th>
                    <td>{year.issues.toLocaleString('en-US')}</td>
                    <td>{billion(year.issued)}</td>
                    {tenors.map((tenor) => (
                      <td key={tenor.key}>{billion(year.tenors[tenor.key]?.issued ?? 0)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="panel-head">
            <div>
              <p>Pricing month, issues with a date</p>
              <h2>Issuance trend</h2>
            </div>
          </div>
          <MonthChart months={book.months} selected={selected} />
          <p className="unit">
            RMB billion. Each bar is the issue size priced in that month, split by tenor.
            {book.years.some((year) => (year.tenors.nodate?.issued ?? 0) > 0)
              ? ' Issues with no date returned are in the year total and not in this trend.'
              : ''}
          </p>
        </>
      ) : (
        <p className="pending">Waiting for the issuance files.</p>
      )}
    </section>
    {book?.coupons && book.issuers && <CouponAndIssuers coupons={book.coupons} issuers={book.issuers} />}
    </>
  )
}

function YearSizeChart({
  years,
  tenors,
  selected,
  onSelect,
}: {
  years: IssueYear[]
  tenors: readonly { key: string; label: string; color: string }[]
  selected: number | null
  onSelect: (year: number) => void
}) {
  const width = 920
  const height = 280
  const pad = { top: 18, right: 8, bottom: 32, left: 64 }
  const max = Math.max(...years.map((year) => year.issued), 1)
  const innerW = width - pad.left - pad.right
  const innerH = height - pad.top - pad.bottom
  const gap = 28
  const barW = (innerW - gap * (years.length - 1)) / years.length

  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="CNH issue size by year and tenor">
      {[0, 0.5, 1].map((share) => {
        const y = pad.top + innerH - share * innerH
        return (
          <g key={share}>
            <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} className="grid" />
            <text x={pad.left - 8} y={y + 4} className="tick" textAnchor="end">
              {billion(max * share)}
            </text>
          </g>
        )
      })}
      {years.map((year, index) => {
        let cursor = pad.top + innerH
        const x = pad.left + index * (barW + gap)
        return (
          <g key={year.year} className="bar-hit" onClick={() => onSelect(year.year)}>
            <rect x={x} y={pad.top} width={barW} height={innerH} fill="transparent" />
            {tenors.map((tenor) => {
              const value = year.tenors[tenor.key]?.issued ?? 0
              const h = (value / max) * innerH
              cursor -= h
              return <rect key={tenor.key} x={x} y={cursor} width={barW} height={h} fill={tenor.color} />
            })}
            {selected === year.year && <rect x={x - 3} y={pad.top} width={barW + 6} height={innerH} className="selected" />}
            <text x={x + barW / 2} y={height - 10} className="tick year-label">
              {year.year}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

function ShareChart({
  years,
  selected,
  onSelect,
}: {
  years: IssueYear[]
  selected: number | null
  onSelect: (year: number) => void
}) {
  const width = 920
  const height = 180
  const pad = { top: 12, right: 8, bottom: 28, left: 64 }
  const innerW = width - pad.left - pad.right
  const innerH = height - pad.top - pad.bottom
  const gap = 28
  const barW = (innerW - gap * (years.length - 1)) / years.length

  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Tenor mix of dated CNH issues by year">
      {[0, 0.5, 1].map((share) => {
        const y = pad.top + innerH - share * innerH
        return (
          <g key={share}>
            <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} className="grid" />
            <text x={pad.left - 8} y={y + 4} className="tick" textAnchor="end">
              {`${Math.round(share * 100)}%`}
            </text>
          </g>
        )
      })}
      {years.map((year, index) => {
        const total = datedIssued(year) || 1
        let cursor = pad.top + innerH
        const x = pad.left + index * (barW + gap)
        return (
          <g key={year.year} className="bar-hit" onClick={() => onSelect(year.year)}>
            {DATED.map((tenor) => {
              const value = year.tenors[tenor.key]?.issued ?? 0
              const h = (value / total) * innerH
              cursor -= h
              return <rect key={tenor.key} x={x} y={cursor} width={barW} height={h} fill={tenor.color} />
            })}
            {selected === year.year && <rect x={x - 3} y={pad.top} width={barW + 6} height={innerH} className="selected" />}
            <text x={x + barW / 2} y={height - 8} className="tick year-label">
              {year.year}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

function MonthChart({ months, selected }: { months: IssueMonth[]; selected: number | null }) {
  const width = 920
  const height = 240
  const pad = { top: 16, right: 8, bottom: 28, left: 56 }
  const max = Math.max(...months.map((month) => month.issued), 1)
  const innerW = width - pad.left - pad.right
  const innerH = height - pad.top - pad.bottom
  const barW = months.length > 0 ? innerW / months.length : 1

  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Monthly CNH issue size by tenor">
      {[0, 0.5, 1].map((share) => {
        const y = pad.top + innerH - share * innerH
        return (
          <g key={share}>
            <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} className="grid" />
            <text x={pad.left - 8} y={y + 4} className="tick" textAnchor="end">
              {billion(max * share)}
            </text>
          </g>
        )
      })}
      {months.map((month, index) => {
        let cursor = pad.top + innerH
        const x = pad.left + index * barW
        const dim = selected != null && !month.month.startsWith(String(selected))
        const showLabel = month.month.endsWith('-01') || index === 0
        return (
          <g key={month.month} opacity={dim ? 0.28 : 1}>
            {DATED.map((tenor) => {
              const value = month.tenors[tenor.key]?.issued ?? 0
              const h = (value / max) * innerH
              cursor -= h
              return <rect key={tenor.key} x={x} y={cursor} width={Math.max(barW - 1, 0.5)} height={h} fill={tenor.color} />
            })}
            {showLabel && (
              <text x={x + barW / 2} y={height - 8} className="tick year-label">
                {month.month.slice(2, 7)}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

function CouponAndIssuers({ coupons, issuers }: { coupons: CouponYear[]; issuers: IssuerTotal[] }) {
  const low = Math.min(...coupons.map((year) => year.weightedExZero))
  const high = Math.max(...coupons.map((year) => year.weightedExZero))
  const lowYear = coupons.find((year) => year.weightedExZero === low)
  const highYear = coupons.find((year) => year.weightedExZero === high)
  const widest = coupons.reduce((best, year) => (year.max > best.max ? year : best), coupons[0])
  const largest = issuers[0]
  const floor = Math.min(...coupons.map((year) => year.min))

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <p>Same 2022–2026 new issues</p>
          <h2>Coupon and largest issuers</h2>
        </div>
        <p className="unit">Amount-weighted · RMB billion</p>
      </div>
      <p className="unit">
        On bonds that pay a coupon, the amount-weighted coupon was {couponPct(highYear?.weightedExZero ?? high)} in{' '}
        {highYear?.year} and {couponPct(lowYear?.weightedExZero ?? low)} in {lowYear?.year}. Zero-coupon issues are kept
        in their own band, so they do not pull that average down. Printed coupons run from {couponPct(floor)} to{' '}
        {couponPct(widest.max)}. Almost all of the size is at 6% or below.
      </p>
      <CouponChart coupons={coupons} />
      <ul className="legend">
        {COUPON_BANDS.map((band) => (
          <li key={band.key}>
            <i style={{ background: band.color }} />
            {band.label}
          </li>
        ))}
      </ul>
      <div className="issue-scroll">
        <table>
          <thead>
            <tr>
              <th>Year</th>
              <th>Weighted, ex-zero</th>
              <th>Weighted, all</th>
              <th>Lowest</th>
              <th>Highest</th>
            </tr>
          </thead>
          <tbody>
            {coupons.map((year) => (
              <tr key={year.year}>
                <th scope="row">{year.year}</th>
                <td>{couponPct(year.weightedExZero)}</td>
                <td>{couponPct(year.weighted)}</td>
                <td>{couponPct(year.min)}</td>
                <td>{couponPct(year.max)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="panel-head">
        <div>
          <p>Ranked by total issue size</p>
          <h2>Largest issuers</h2>
        </div>
      </div>
      <p className="unit">
        {largest?.name} accounts for RMB {billion(largest?.issued ?? 0)} bn across {largest?.issues.toLocaleString('en-US')}{' '}
        issues. The list uses the issuer name on the Bloomberg file, so a bank’s branches are separate rows.
      </p>
      <div className="issue-scroll">
        <table>
          <thead>
            <tr>
              <th>Issuer</th>
              <th>Issues</th>
              <th>Total</th>
              {coupons.map((year) => (
                <th key={year.year}>{year.year}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {issuers.map((issuer) => (
              <tr key={issuer.name}>
                <th scope="row">
                  <span className="issuer-name">{issuer.name}</span>
                  <span className="issuer-bar" style={{ width: `${(issuer.issued / (largest?.issued || 1)) * 100}%` }} />
                </th>
                <td>{issuer.issues.toLocaleString('en-US')}</td>
                <td>{billion(issuer.issued)}</td>
                {coupons.map((year) => (
                  <td key={year.year}>{billion(issuer.years[String(year.year)] ?? 0)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function CouponChart({ coupons }: { coupons: CouponYear[] }) {
  const width = 920
  const height = 260
  const pad = { top: 18, right: 8, bottom: 32, left: 64 }
  const totals = coupons.map((year) => COUPON_BANDS.reduce((sum, band) => sum + (year.bands[band.key] ?? 0), 0))
  const max = Math.max(...totals, 1)
  const innerW = width - pad.left - pad.right
  const innerH = height - pad.top - pad.bottom
  const gap = 28
  const barW = (innerW - gap * (coupons.length - 1)) / coupons.length

  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="CNH issue size by coupon band and year">
      {[0, 0.5, 1].map((share) => {
        const y = pad.top + innerH - share * innerH
        return (
          <g key={share}>
            <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} className="grid" />
            <text x={pad.left - 8} y={y + 4} className="tick" textAnchor="end">
              {billion(max * share)}
            </text>
          </g>
        )
      })}
      {coupons.map((year, index) => {
        let cursor = pad.top + innerH
        const x = pad.left + index * (barW + gap)
        return (
          <g key={year.year}>
            {COUPON_BANDS.map((band) => {
              const value = year.bands[band.key] ?? 0
              const heightOfBand = (value / max) * innerH
              cursor -= heightOfBand
              return <rect key={band.key} x={x} y={cursor} width={barW} height={heightOfBand} fill={band.color} />
            })}
            <text x={x + barW / 2} y={height - 10} className="tick year-label">
              {year.year}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

