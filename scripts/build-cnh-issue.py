"""Turn the 2022-2026 Bloomberg CNH workbooks into public/cnh-issuance.json."""

import json
from collections import defaultdict
from datetime import date, datetime
from pathlib import Path

import openpyxl

SOURCE = Path(r"C:\Users\ycgar\Desktop\GL\cursor_data")
OUT = Path(__file__).resolve().parents[1] / "public" / "cnh-issuance.json"
TENOR_KEYS = ("y1", "y3", "y5", "y7", "y10", "y15", "y15p", "perp")


def parse_date(value):
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if isinstance(value, str):
        text = value.strip()
        if not text or text.startswith("#"):
            return None
        for fmt in ("%m/%d/%Y", "%Y-%m-%d"):
            try:
                return datetime.strptime(text, fmt).date()
            except ValueError:
                pass
    return None


def tenor_key(priced, maturity):
    if maturity is None:
        return "perp"
    years = (maturity - priced).days / 365.25
    if years <= 1:
        return "y1"
    if years <= 3:
        return "y3"
    if years <= 5:
        return "y5"
    if years <= 7:
        return "y7"
    if years <= 10:
        return "y10"
    if years <= 15:
        return "y15"
    return "y15p"


def empty_tenors():
    return {key: {"count": 0, "issued": 0} for key in (*TENOR_KEYS, "nodate")}


rows = []
for year in range(2022, 2027):
    book = openpyxl.load_workbook(SOURCE / f"{year}_cnh_issue.xlsx", read_only=True, data_only=True)
    sheet = book["Bonds"]
    iterator = sheet.iter_rows(values_only=True)
    next(iterator)
    for record in iterator:
        if not record:
            continue
        amount = record[9] if isinstance(record[9], (int, float)) else None
        if not amount:
            continue
        rows.append(
            {
                "fileYear": year,
                "issuer": record[0],
                "ticker": record[1],
                "priced": parse_date(record[2]),
                "coupon": record[3],
                "maturity": parse_date(record[4]),
                "amount": float(amount),
            }
        )
    book.close()

seen = set()
kept = []
for row in rows:
    if row["priced"] is None:
        kept.append(row)
        continue
    key = (row["issuer"], row["ticker"], row["priced"].isoformat(), row["maturity"].isoformat() if row["maturity"] else "", row["coupon"], row["amount"])
    if key in seen:
        continue
    seen.add(key)
    kept.append(row)

by_year = defaultdict(empty_tenors)
year_issues = defaultdict(int)
year_issued = defaultdict(float)
by_month = defaultdict(empty_tenors)

for row in kept:
    if row["priced"] is None:
        year = row["fileYear"]
        bucket = "nodate"
    else:
        year = row["priced"].year
        bucket = tenor_key(row["priced"], row["maturity"])
        month = f"{row['priced'].year}-{row['priced'].month:02d}"
        by_month[month][bucket]["count"] += 1
        by_month[month][bucket]["issued"] += row["amount"]
    by_year[year][bucket]["count"] += 1
    by_year[year][bucket]["issued"] += row["amount"]
    year_issues[year] += 1
    year_issued[year] += row["amount"]

def pack(bucket):
    return {key: {"count": value["count"], "issued": round(value["issued"])} for key, value in bucket.items()}

years = []
for year in range(2022, 2027):
    years.append(
        {
            "year": year,
            "issues": year_issues[year],
            "issued": round(year_issued[year]),
            "tenors": pack(by_year[year]),
        }
    )

start = date(2022, 1, 1)
end_year = max(row["priced"].year for row in kept if row["priced"])
end_month = max(row["priced"].month for row in kept if row["priced"] and row["priced"].year == end_year)
months = []
cursor = start
while (cursor.year, cursor.month) <= (end_year, end_month):
    key = f"{cursor.year}-{cursor.month:02d}"
    bucket = by_month.get(key, empty_tenors())
    issued = sum(bucket[name]["issued"] for name in TENOR_KEYS)
    months.append({"month": key, "issued": round(issued), "tenors": pack(bucket)})
    next_month = 1 if cursor.month == 12 else cursor.month + 1
    next_year = cursor.year + 1 if cursor.month == 12 else cursor.year
    cursor = date(next_year, next_month, 1)

snapshot = {
    "asOf": datetime.now().astimezone().isoformat(timespec="seconds"),
    "source": "Bloomberg CNY new-issue files supplied for 2022-2026",
    "unit": "CNY",
    "years": years,
    "months": months,
}

OUT.write_text(json.dumps(snapshot), encoding="utf-8")
print(f"Wrote {OUT}")
for year in years:
    nodate = year["tenors"]["nodate"]["issued"] / 1e9
    print(year["year"], year["issues"], round(year["issued"] / 1e9, 1), "no-date bn", round(nodate, 1))
