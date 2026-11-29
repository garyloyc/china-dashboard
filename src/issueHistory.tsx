import { useMemo, useState } from 'react'
import { billion } from './cnh.ts'

export type IssueSlice = { count: number; issued: number }
export type IssueYear = { year: number; issues: number; issued: number; tenors: Record<string, IssueSlice> }
export type IssueMonth = { month: string; issued: number; tenors: Record<string, IssueSlice> }
export type CouponAverage = {
  average: number | null
  observations: number
  weighted: number | null
  weightedObservations: number
}
export type CouponYear = {
  year: number
  min: number
  max: number
  weighted: number
  weightedExZero: number
  bands: Record<string, number>
  excludedOver15: number
  averageByTenor: {
    shorterThan5Y: CouponAverage
    longerThan10Y: CouponAverage
    gapBps: number | null
  }
}
export type IssuerTotal = { name: string; issues: number; issued: number; years: Record<string, number> }
export type IssuerYearTotal = {
  name: string
  issues: number
  issued: number
  tenors: Record<string, IssueSlice>
}
export type IssueBook = {
  asOf: string
  unit: string
  years: IssueYear[]
  months: IssueMonth[]
  coupons: CouponYear[]
  issuers: IssuerTotal[]
  issuersByYear: Record<string, IssuerYearTotal[]>
}

export const ISSUE_TENORS = [
  { key: 'y1', label: '≤1Y', color: '#8d907f' },
  { key: 'y3', label: '>1–3Y (incl. 3Y)', color: '#c6a15a' },
  { key: 'y5', label: '>3–5Y (incl. 5Y)', color: '#e4d2a4' },
  { key: 'y7', label: '>5–7Y (incl. 7Y)', color: '#7dba6a' },
  { key: 'y10', label: '>7–10Y (incl. 10Y)', color: '#6a9eae' },
  { key: 'y15', label: '>10–15Y (incl. 15Y)', color: '#d08a55' },
  { key: 'y15p', label: '>15Y', color: '#e07a62' },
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
  const [issuerSearch, setIssuerSearch] = useState('')
  const [issuerSort, setIssuerSort] = useState<'desc' | 'asc'>('desc')
  const [issuerPage, setIssuerPage] = useState(1)
  const displayedYear = selected ?? book?.years.at(-1)?.year ?? null
  const active = book?.years.find((year) => year.year === displayedYear) ?? null
  const tenors = ISSUE_TENORS.filter(
    (tenor) => tenor.key !== 'nodate' || book?.years.some((year) => (year.tenors.nodate?.issued ?? 0) > 0),
  )
  const issuerRows = useMemo(() => {
    if (!book || displayedYear === null) return []
    const query = issuerSearch.trim().toLowerCase()
    return [...(book.issuersByYear[String(displayedYear)] ?? [])]
      .filter((issuer) => issuer.name.toLowerCase().includes(query))
      .sort((a, b) => issuerSort === 'desc' ? b.issued - a.issued : a.issued - b.issued)
  }, [book, displayedYear, issuerSearch, issuerSort])
  const issuerPageSize = 20
  const issuerPageCount = Math.max(1, Math.ceil(issuerRows.length / issuerPageSize))
  const visibleIssuerRows = issuerRows.slice((Math.min(issuerPage, issuerPageCount) - 1) * issuerPageSize, Math.min(issuerPage, issuerPageCount) * issuerPageSize)

  return (
    <>
    <section className="panel">
      <div className="panel-head">
        <div>
          <p>2022–2026, including matured bonds</p>
          <h2>CNH new issues</h2>
        </div>
        <p className="unit">Bloomberg CNY-coded Dim Sum files · CNH billion</p>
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
          <YearSizeChart years={book.years} tenors={tenors} selected={displayedYear} onSelect={setSelected} />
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
              ? `${active.year}: ${active.issues.toLocaleString('en-US')} issues, CNH ${billion(active.issued)} bn issued.`
              : 'Select a year to read its total. The bars compare issue size.'}
          </p>
          {active && (
            <div className="issuer-controls">
              <label>
                Year detail
                <select value={active.year} onChange={(event) => { setSelected(Number(event.target.value)); setIssuerPage(1) }}>
                  {book.years.map((year) => <option key={year.year} value={year.year}>{year.year}</option>)}
                </select>
              </label>
              <label>
                Find issuer
                <input value={issuerSearch} onChange={(event) => { setIssuerSearch(event.target.value); setIssuerPage(1) }} placeholder="Issuer name" />
              </label>
              <button type="button" onClick={() => { setIssuerSort((current) => current === 'desc' ? 'asc' : 'desc'); setIssuerPage(1) }}>
                {issuerSort === 'desc' ? 'Highest first' : 'Lowest first'}
              </button>
            </div>
          )}
          <div className="panel-head">
            <div>
              <p>Share of issue size, where dates were returned</p>
              <h2>Tenor mix</h2>
            </div>
          </div>
          <ShareChart years={book.years} selected={displayedYear} onSelect={setSelected} />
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
                  <tr key={year.year} className={displayedYear === year.year ? 'is-selected' : undefined} onClick={() => setSelected(year.year)}>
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
          <div className="panel-head issuer-profile-head">
            <div>
              <p>Selected issue year · {active?.year ?? displayedYear}</p>
              <h2>Issuer ranking and tenor profile</h2>
            </div>
            <p className="unit">Amounts in CNH billion · highest total first</p>
          </div>
          <p className="unit">
            Each issuer row shows issue size in every tenor bucket. Lead tenor is the largest dated bucket, including perpetuals.
            The source currency code is CNY; these are offshore CNH Dim Sum issues.
          </p>
          {issuerRows.length > 0 ? (
            <div className="issue-scroll">
              <table className="issuer-tenor-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Issuer</th>
                    <th>Issues</th>
                    <th>Lead tenor</th>
                    <th>Total CNH bn</th>
                    {tenors.map((tenor) => <th key={tenor.key}>{tenor.label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {visibleIssuerRows.map((issuer, index) => (
                    <tr key={issuer.name}>
                      <td>{(Math.min(issuerPage, issuerPageCount) - 1) * issuerPageSize + index + 1}</td>
                      <th scope="row">{issuer.name}</th>
                      <td>{issuer.issues.toLocaleString('en-US')}</td>
                      <td>{leadingIssueTenor(issuer)}</td>
                      <td>{billion(issuer.issued)}</td>
                      {tenors.map((tenor) => (
                        <td key={tenor.key}>{billion(issuer.tenors[tenor.key]?.issued ?? 0)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="pending">No issuer names match this search.</p>
          )}
          <div className="issuer-pagination">
            <p className="unit">
              Showing {issuerRows.length ? (Math.min(issuerPage, issuerPageCount) - 1) * issuerPageSize + 1 : 0}–{Math.min(issuerPage, issuerPageCount) * issuerPageSize < issuerRows.length ? Math.min(issuerPage, issuerPageCount) * issuerPageSize : issuerRows.length} of {issuerRows.length.toLocaleString('en-US')} issuers
            </p>
            <div>
              <button type="button" disabled={issuerPage <= 1} onClick={() => setIssuerPage((page) => Math.max(1, page - 1))}>Previous</button>
              <span>Page {Math.min(issuerPage, issuerPageCount)} of {issuerPageCount}</span>
              <button type="button" disabled={issuerPage >= issuerPageCount} onClick={() => setIssuerPage((page) => Math.min(issuerPageCount, page + 1))}>Next</button>
            </div>
          </div>
          <div className="panel-head">
            <div>
              <p>Pricing month, issues with a date</p>
              <h2>Issuance trend</h2>
            </div>
          </div>
          <MonthChart months={book.months} selected={displayedYear} />
          <p className="unit">
            CNH billion. Each bar is the issue size priced in that month, split by tenor.
            {book.years.some((year) => (year.tenors.nodate?.issued ?? 0) > 0)
              ? ' Issues with no date returned are in the year total and not in this trend.'
              : ''}
          </p>
        </>
      ) : (
        <p className="pending">Loading historical issue data…</p>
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

function leadingIssueTenor(issuer: IssuerYearTotal) {
  const datedTenors = ISSUE_TENORS.filter((tenor) => tenor.key !== 'nodate')
  const leading = datedTenors.reduce((best, tenor) =>
    (issuer.tenors[tenor.key]?.issued ?? 0) > (issuer.tenors[best.key]?.issued ?? 0) ? tenor : best,
  datedTenors[0])
  const datedAmount = datedTenors.reduce((sum, tenor) => sum + (issuer.tenors[tenor.key]?.issued ?? 0), 0)
  return datedAmount > 0 ? leading.label : ISSUE_TENORS.find((tenor) => tenor.key === 'nodate')?.label ?? '—'
}

function CouponAndIssuers({ coupons, issuers }: { coupons: CouponYear[]; issuers: IssuerTotal[] }) {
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
        <p className="unit">Issue size in CNH billion</p>
      </div>
      <p className="unit">
        Coupon statistics exclude values above 15%; exactly 15% remains included. The cutoff applies only to coupon statistics, not issue-size totals, tenor totals, or issuer rankings. Zero-coupon issues remain included.
        After this filter, printed coupons range from {couponPct(floor)} to {couponPct(widest.max)}.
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
              <th>Coupons excluded &gt;15%</th>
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
                <td>{year.excludedOver15.toLocaleString('en-US')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section className="coupon-average-section" aria-label="Average coupon by tenor and year">
        <div className="panel-head">
          <div>
            <p>Simple coupon averages · zero-coupon bonds included</p>
            <h2>Average coupon by tenor</h2>
          </div>
          <p className="unit">&lt;5Y vs &gt;10Y · mean coupon and long-short gap</p>
        </div>
        <p className="unit">
          Short-tenor bonds are strictly under 5 years; long-tenor bonds are strictly over 10 years. Bonds with tenor exactly 5 or 10 years are excluded from these two averages. The gap is the &gt;10Y average minus the &lt;5Y average, in basis points.
        </p>
        <CouponAverageChart coupons={coupons} />
        <ul className="legend coupon-average-legend">
          <li><i className="coupon-short-swatch" />Shorter than 5Y</li>
          <li><i className="coupon-long-swatch" />Longer than 10Y</li>
        </ul>
        <div className="issue-scroll">
          <table className="coupon-average-table">
            <thead>
              <tr>
                <th>Year</th>
                <th>Avg &lt;5Y</th>
                <th>Avg &gt;10Y</th>
                <th>Long − short</th>
                <th>Count &lt;5Y</th>
                <th>Count &gt;10Y</th>
                <th>Weighted &lt;5Y</th>
                <th>Weighted &gt;10Y</th>
              </tr>
            </thead>
            <tbody>
              {coupons.map((year) => (
                <tr key={year.year}>
                  <th scope="row">{year.year}</th>
                  <td>{year.averageByTenor.shorterThan5Y.average === null ? '—' : couponPct(year.averageByTenor.shorterThan5Y.average)}</td>
                  <td>{year.averageByTenor.longerThan10Y.average === null ? '—' : couponPct(year.averageByTenor.longerThan10Y.average)}</td>
                  <td>{year.averageByTenor.gapBps === null ? '—' : `${year.averageByTenor.gapBps > 0 ? '+' : ''}${year.averageByTenor.gapBps.toFixed(1)} bp`}</td>
                  <td>{year.averageByTenor.shorterThan5Y.observations.toLocaleString('en-US')}</td>
                  <td>{year.averageByTenor.longerThan10Y.observations.toLocaleString('en-US')}</td>
                  <td>{year.averageByTenor.shorterThan5Y.weighted === null ? '—' : couponPct(year.averageByTenor.shorterThan5Y.weighted)}</td>
                  <td>{year.averageByTenor.longerThan10Y.weighted === null ? '—' : couponPct(year.averageByTenor.longerThan10Y.weighted)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="panel-head">
        <div>
          <p>Ranked by total issue size</p>
          <h2>Largest issuers across all years</h2>
        </div>
      </div>
      <p className="unit">
        {largest?.name} accounts for CNH {billion(largest?.issued ?? 0)} bn across {largest?.issues.toLocaleString('en-US')}{' '}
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

function CouponAverageChart({ coupons }: { coupons: CouponYear[] }) {
  const width = 920
  const height = 250
  const pad = { top: 20, right: 18, bottom: 32, left: 64 }
  const innerW = width - pad.left - pad.right
  const innerH = height - pad.top - pad.bottom
  const averages = coupons.flatMap((year) => [year.averageByTenor.shorterThan5Y.average, year.averageByTenor.longerThan10Y.average])
    .filter((value): value is number => value !== null)
  const max = Math.max(0.5, Math.ceil(Math.max(...averages, 0.5) * 2) / 2)
  const x = (index: number) => coupons.length <= 1 ? pad.left + innerW / 2 : pad.left + (index / (coupons.length - 1)) * innerW
  const y = (value: number) => pad.top + innerH - (value / max) * innerH
  const series = [
    { key: 'shorterThan5Y', className: 'coupon-average-short', label: 'Shorter than 5Y' },
    { key: 'longerThan10Y', className: 'coupon-average-long', label: 'Longer than 10Y' },
  ] as const

  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Simple average coupon for issues shorter than 5 years and longer than 10 years by year">
      {[0, 0.5, 1].map((share) => {
        const value = max * share
        const yy = y(value)
        return (
          <g key={share}>
            <line x1={pad.left} x2={width - pad.right} y1={yy} y2={yy} className="grid" />
            <text x={pad.left - 8} y={yy + 4} className="tick" textAnchor="end">{value.toFixed(1)}%</text>
          </g>
        )
      })}
      {series.map((item) => {
        const points = coupons.map((year, index) => {
          const value = year.averageByTenor[item.key].average
          return value === null ? null : { x: x(index), y: y(value), value, year: year.year }
        }).filter((point): point is { x: number; y: number; value: number; year: number } => point !== null)
        const path = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ')
        return (
          <g key={item.key} className={item.className}>
            <path d={path} />
            {points.map((point) => (
              <circle key={point.year} cx={point.x} cy={point.y} r="4">
                <title>{`${point.year}: ${couponPct(point.value)}`}</title>
              </circle>
            ))}
          </g>
        )
      })}
      {coupons.map((year, index) => (
        <text key={year.year} x={x(index)} y={height - 8} className="tick year-label">{year.year}</text>
      ))}
    </svg>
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

