"use strict";
(() => {
  var __defProp = Object.defineProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // src/math.ts
  function tierAt(tiers, value) {
    let index = 0;
    while (index + 1 < tiers.length && value >= tiers[index + 1].floor) index++;
    return tiers[index];
  }
  function check(valid, message) {
    if (!valid) throw new RangeError(message);
  }
  function positive(value) {
    return Number.isFinite(value) && value > 0;
  }
  function calculate(position) {
    const {
      entry,
      mark = entry,
      leverage,
      side = "long",
      mode: mode2 = "isolated",
      extraMargin = 0,
      feeBps = 0,
      target
    } = position;
    check(side === "long" || side === "short", "Expected long or short");
    check(mode2 === "isolated" || mode2 === "cross", "Expected isolated or cross");
    check(
      positive(entry) && positive(mark) && (target === void 0 || positive(target)),
      "Prices must be positive"
    );
    check(
      position.size === void 0 !== (position.notional === void 0),
      "Enter either size or notional"
    );
    const size = position.size ?? (position.notional ?? 0) / entry;
    const notional = position.notional ?? size * entry;
    check(positive(notional) && positive(size) && positive(size * mark), "Invalid position size");
    check(positive(leverage) && leverage >= 1, "Leverage must be at least 1\xD7");
    check(Number.isFinite(extraMargin) && extraMargin >= 0, "Extra margin must be nonnegative");
    const fee = feeBps / 1e4;
    check(Number.isFinite(fee) && fee >= 0, "Invalid fee");
    const tiers = position.mmr === void 0 && position.tiers ? position.tiers : [{ floor: 0, mmr: position.mmr ?? 5e-3, maxLeverage: leverage }];
    check(tiers[0]?.floor === 0, "Tiers must start at zero");
    const direction = side === "long" ? 1 : -1;
    const initialMargin = notional / leverage;
    const collateral = initialMargin + (mode2 === "cross" ? extraMargin : 0);
    const bankruptcyValue = notional - direction * collateral;
    const bankruptcyPrice = Math.max(0, bankruptcyValue / size);
    let deduction = 0;
    let maintenanceMargin = 0;
    let liquidationPrice = 0;
    for (const [index, tier] of tiers.entries()) {
      const { mmr, floor } = tier;
      const prev = tiers[index - 1];
      check(Number.isFinite(floor) && (!prev || floor > prev.floor), "Invalid tier floors");
      check(
        Number.isFinite(mmr) && mmr >= (prev?.mmr ?? 0) && mmr + fee < 1,
        "Check maintenance rates and fee"
      );
      if (prev) deduction += floor * (mmr - prev.mmr);
      if (size * mark >= floor) maintenanceMargin = size * mark * mmr - deduction;
      const root = (bankruptcyValue - direction * deduction) / (1 - direction * (mmr + fee));
      if (root >= floor) liquidationPrice = root / size;
    }
    const distanceUsd = direction * (mark - liquidationPrice);
    const targetPnl = target === void 0 ? null : size * (direction * (target - entry) - fee * (target + entry));
    const result = {
      notional,
      size,
      initialMargin,
      maintenanceMargin,
      bankruptcyPrice,
      liquidationPrice,
      distanceUsd,
      distancePct: distanceUsd / mark * 100,
      targetPnl
    };
    check(
      Object.values(result).every((v) => v === null || Number.isFinite(v)),
      "Values out of range"
    );
    return result;
  }

  // src/markets.ts
  var symbols = ["BTC", "ETH", "SOL"];
  var markets = {
    gateio: { name: "Gate.io", BTC: "BTC_USDT", ETH: "ETH_USDT", SOL: "SOL_USDT" },
    kucoin: { name: "KuCoin", BTC: "XBTUSDTM", ETH: "ETHUSDTM", SOL: "SOLUSDTM" },
    coinbase: {
      name: "Coinbase",
      BTC: "BTC_USDC-PERPETUAL",
      ETH: "ETH_USDC-PERPETUAL",
      SOL: "SOL_USDC-PERPETUAL"
    },
    hyperliquid: { name: "Hyperliquid", BTC: "BTC", ETH: "ETH", SOL: "SOL" },
    kraken: { name: "Kraken", BTC: "PF_XBTUSD", ETH: "PF_ETHUSD", SOL: "PF_SOLUSD" },
    htx: { name: "HTX", BTC: "BTC-USDT", ETH: "ETH-USDT", SOL: "SOL-USDT" },
    binance: { name: "Binance", BTC: "BTCUSDT", ETH: "ETHUSDT", SOL: "SOLUSDT" },
    bybit: { name: "Bybit", BTC: "BTCUSDT", ETH: "ETHUSDT", SOL: "SOLUSDT" },
    okx: { name: "OKX", BTC: "BTC-USDT-SWAP", ETH: "ETH-USDT-SWAP", SOL: "SOL-USDT-SWAP" },
    bitget: { name: "Bitget", BTC: "BTCUSDT", ETH: "ETHUSDT", SOL: "SOLUSDT" }
  };
  var exchanges = Object.keys(markets);
  function sample(exchange, symbol) {
    const [basisPoints, maxLeverage] = {
      gateio: [50, 100],
      kucoin: [50, 100],
      coinbase: [250, 20],
      hyperliquid: [125, 40],
      kraken: [100, 50],
      htx: [50, 100],
      binance: [40, 125],
      bybit: [50, 100],
      okx: [40, 100],
      bitget: [50, 100]
    }[exchange];
    const mmr = basisPoints / 1e4 * (symbol === "SOL" ? 1.5 : 1);
    return {
      exchange,
      symbol,
      instrument: markets[exchange][symbol],
      markPrice: { BTC: 67432.8, ETH: 3521.46, SOL: 148.63 }[symbol],
      fundingRate: 1e-4,
      tierSource: "illustrative",
      maxLeverage,
      tiers: [
        { floor: 0, mmr, maxLeverage },
        { floor: 5e4, mmr: mmr * 1.5, maxLeverage: Math.floor(maxLeverage / 2) },
        { floor: 25e4, mmr: mmr * 2.5, maxLeverage: Math.floor(maxLeverage / 4) }
      ]
    };
  }

  // browser/style.css
  var style_default = ':host {\n  --bg: #131922;\n  --panel: #171f2b;\n  --field: #0e141d;\n  --line: #2b3544;\n  --edge: #344052;\n  --text: #f2f6fc;\n  --muted: #a2afc1;\n  --dim: #8897ab;\n  --accent: #52e0bf;\n  --danger: #ff7886;\n  --blue: #85aeff;\n  --amber: #f6bf66;\n  --tint: #153c38;\n  --loss: #43252f;\n  display: block;\n  container-type: inline-size;\n  color-scheme: dark;\n  color: var(--text);\n  font:\n    14px / 1.45 -apple-system,\n    BlinkMacSystemFont,\n    "Segoe UI",\n    Arial,\n    sans-serif;\n  font-variant-numeric: tabular-nums;\n  text-align: left;\n}\n:host([theme="light"]) {\n  --bg: #fff;\n  --panel: #f6f9fc;\n  --field: #fff;\n  --line: #dce3eb;\n  --edge: #c9d2dc;\n  --text: #17212e;\n  --muted: #4e6074;\n  --dim: #58697b;\n  --accent: #007e68;\n  --danger: #c3324b;\n  --blue: #3260bf;\n  --amber: #995800;\n  --tint: #d9f6ec;\n  --loss: #ffe4e9;\n  color-scheme: light;\n}\n* {\n  box-sizing: border-box;\n}\nh1,\nh2,\np {\n  margin: 0;\n}\nsvg {\n  display: block;\n  flex-shrink: 0;\n}\nbutton,\nselect,\ninput {\n  font: inherit;\n  color: inherit;\n  border: 0;\n  background: none;\n  margin: 0;\n  padding: 0;\n  min-width: 0;\n}\nbutton,\nselect,\nsummary,\ninput[type="range"] {\n  cursor: pointer;\n}\n:focus-visible {\n  outline: 2px solid var(--accent);\n  outline-offset: 3px;\n}\n.card {\n  background: var(--bg);\n  border: 1px solid var(--line);\n  border-radius: 20px;\n  overflow: hidden;\n  box-shadow: 0 24px 64px #0002;\n}\nheader,\n.row,\n.inline,\n.field,\n.actions,\n.toggle,\n.source,\nbutton,\n.statline {\n  display: flex;\n  align-items: center;\n}\n.row,\nheader,\n.statline {\n  justify-content: space-between;\n  gap: 12px;\n}\nheader {\n  padding: 21px 30px;\n  border-bottom: 1px solid var(--line);\n}\n.inline {\n  gap: 11px;\n}\nh1 {\n  font-size: 21px;\n  font-weight: 650;\n  letter-spacing: -0.65px;\n}\nh2 {\n  font-size: 16px;\n  letter-spacing: -0.25px;\n}\n.logo {\n  width: 34px;\n  height: 34px;\n  display: grid;\n  place-items: center;\n  background: var(--accent);\n  color: var(--field);\n  border-radius: 10px;\n}\nbutton {\n  justify-content: center;\n  gap: 6px;\n  color: var(--muted);\n  font-size: 13px;\n  font-weight: 550;\n  transition:\n    background 0.15s,\n    color 0.15s;\n}\n.actions {\n  gap: 15px;\n}\n.source {\n  font-size: 12px;\n  color: var(--muted);\n  gap: 8px;\n}\n.source:before {\n  content: "";\n  width: 7px;\n  height: 7px;\n  border-radius: 50%;\n  background: var(--amber);\n}\n.source[data-live="true"]:before {\n  background: var(--accent);\n}\n#theme {\n  border: 1px solid var(--edge);\n  border-radius: 9px;\n  width: 34px;\n  height: 34px;\n}\nmain {\n  display: grid;\n  grid-template-columns: 1fr 1.06fr;\n}\nsection {\n  min-width: 0;\n  padding: 27px 30px;\n  display: flex;\n  flex-direction: column;\n  gap: 21px;\n}\n.setup {\n  border-right: 1px solid var(--line);\n}\n.results {\n  background: var(--panel);\n  gap: 22px;\n  justify-content: space-between;\n}\n.grid {\n  display: grid;\n  grid-template-columns: 1fr 1fr;\n  gap: 16px;\n}\n.grid > * {\n  min-width: 0;\n}\nlabel,\n.label,\nsummary,\nfooter,\n.unit {\n  font-size: 13px;\n  color: var(--muted);\n}\nlabel,\n.label {\n  display: block;\n  font-weight: 500;\n  line-height: 20px;\n}\nsummary {\n  font-size: 12px;\n}\nbutton:hover,\nsummary:hover {\n  color: var(--text);\n}\n.target > div {\n  text-align: right;\n}\noutput,\nb {\n  overflow-wrap: anywhere;\n}\n.field,\n.toggle {\n  height: 44px;\n  background: var(--field);\n  border: 1px solid var(--edge);\n  border-radius: 9px;\n  margin-top: 7px;\n  position: relative;\n}\n.field {\n  padding: 0 12px;\n  gap: 8px;\n  color: var(--text);\n  font-size: 15px;\n  font-weight: 550;\n}\n.field:focus-within {\n  border-color: var(--accent);\n}\n.field input,\n.field select {\n  width: 100%;\n  height: 100%;\n  appearance: none;\n  outline: none;\n}\n.field input::-webkit-inner-spin-button,\n.field input::-webkit-outer-spin-button {\n  appearance: none;\n}\n.field input {\n  appearance: textfield;\n}\n.field select {\n  position: absolute;\n  inset: 0;\n  padding: 0 30px 0 40px;\n  z-index: 1;\n}\noption {\n  background: var(--field);\n}\n.field .chevron {\n  margin-left: auto;\n  color: var(--muted);\n  pointer-events: none;\n}\n.coin {\n  display: grid;\n  place-items: center;\n  width: 20px;\n  height: 20px;\n  border-radius: 50%;\n  background: var(--edge);\n  font-size: 12px;\n}\n.unit {\n  font-weight: 500;\n}\n.toggle {\n  padding: 3px;\n  gap: 3px;\n}\n.toggle button {\n  flex: 1;\n  height: 100%;\n  border-radius: 6px;\n  font-size: 14px;\n}\n.toggle [aria-pressed="true"] {\n  background: var(--line);\n  color: var(--text);\n}\n#long[aria-pressed="true"] {\n  color: var(--accent);\n  background: var(--tint);\n}\n#short[aria-pressed="true"] {\n  color: var(--danger);\n  background: var(--loss);\n}\n.mini {\n  font-size: 12px;\n  color: var(--accent);\n}\n#unit {\n  color: var(--muted);\n  font-size: 12px;\n}\n#leverageValue {\n  background: var(--tint);\n  color: var(--accent);\n  font-weight: 650;\n  padding: 2px 9px;\n  border-radius: 6px;\n}\n#leverage {\n  appearance: none;\n  display: block;\n  width: 100%;\n  height: 5px;\n  border-radius: 8px;\n  background: linear-gradient(to right, var(--accent) var(--progress), var(--edge) var(--progress));\n  margin: 16px 0 12px;\n}\n#leverage::-webkit-slider-thumb {\n  appearance: none;\n  width: 16px;\n  height: 16px;\n  border: 3px solid var(--bg);\n  border-radius: 50%;\n  background: var(--accent);\n  box-shadow: 0 0 0 1px var(--accent);\n}\n#leverage::-moz-range-thumb {\n  background: var(--accent);\n  border: 3px solid var(--bg);\n  border-radius: 50%;\n}\n#ticks button {\n  font-size: 12px;\n  color: var(--dim);\n}\n#ticks button:hover {\n  color: var(--accent);\n}\n.estimate {\n  font-weight: 500;\n  font-size: 14px;\n  color: var(--muted);\n}\n.estimate svg {\n  color: var(--danger);\n}\n#liq {\n  display: block;\n  font-weight: 650;\n  letter-spacing: -1.6px;\n  font-size: clamp(34px, 4.4cqw, 44px);\n  line-height: 1.26;\n  margin: 8px 0;\n  color: var(--danger);\n}\n#distance {\n  font-size: 13px;\n  flex-wrap: wrap;\n  color: var(--muted);\n  gap: 8px;\n}\n#pct {\n  padding: 3px 8px;\n  border-radius: 6px;\n  background: var(--loss);\n  color: var(--danger);\n  font-weight: 650;\n}\n#distanceUsd {\n  color: var(--text);\n  font-weight: 550;\n}\n#bar {\n  background: var(--field);\n  border: 1px solid var(--line);\n  border-radius: 12px;\n  padding: 13px 15px;\n}\n#bar svg {\n  width: 100%;\n  height: 66px;\n}\n.levels {\n  display: flex;\n  justify-content: space-between;\n  gap: 5px;\n  color: var(--muted);\n  font-size: 12px;\n}\n.levels div:last-child {\n  text-align: right;\n}\n.levels b {\n  display: block;\n  color: var(--text);\n  font-size: 14px;\n  font-weight: 550;\n}\n.stats {\n  display: grid;\n  gap: 10px;\n}\n.statline {\n  color: var(--muted);\n}\n.statline b {\n  font-size: 15px;\n  font-weight: 600;\n  color: var(--text);\n}\n.target {\n  border-top: 1px solid var(--line);\n  padding-top: 18px;\n  align-items: end;\n}\n#pnl {\n  display: block;\n  font-weight: 600;\n  line-height: 44px;\n  margin-top: 7px;\n  font-size: 21px;\n  letter-spacing: -0.5px;\n}\nfooter {\n  padding: 15px 30px;\n  border-top: 1px solid var(--line);\n  color: var(--dim);\n  font-size: 12px;\n}\ndetails p {\n  max-width: 75ch;\n  margin-top: 10px;\n  line-height: 1.65;\n}\n#warning {\n  color: var(--amber);\n  font-size: 13px;\n}\n@container (max-width: 820px) {\n  section {\n    padding: 22px 18px;\n  }\n  .grid {\n    gap: 10px;\n  }\n  header,\n  footer {\n    padding-inline: 18px;\n  }\n  .field {\n    padding-inline: 9px;\n    gap: 4px;\n  }\n  .field select {\n    padding-left: 34px;\n  }\n  .toggle button {\n    font-size: 13px;\n  }\n  .row {\n    gap: 5px;\n  }\n}\n@container (max-width: 700px) {\n  main {\n    display: block;\n  }\n  .setup {\n    border: 0;\n    border-bottom: 1px solid var(--line);\n  }\n  section {\n    gap: 16px;\n  }\n  .results {\n    gap: 18px;\n  }\n  h1 {\n    font-size: 17px;\n  }\n  .logo {\n    width: 29px;\n    height: 29px;\n  }\n  header {\n    flex-wrap: wrap;\n    padding-block: 16px;\n  }\n  .actions {\n    gap: 10px;\n  }\n  #theme {\n    height: 29px;\n    width: 29px;\n  }\n}\n@container (max-width: 480px) {\n  .card {\n    border-radius: 12px;\n  }\n  header {\n    position: relative;\n    display: block;\n  }\n  #theme {\n    position: absolute;\n    top: 15px;\n    right: 17px;\n  }\n  .actions {\n    margin: 6px 0 0 40px;\n  }\n  #pnl {\n    font-size: 18px;\n  }\n  .field {\n    font-size: 14px;\n  }\n  .toggle button {\n    gap: 2px;\n  }\n  .unit,\n  .mini,\n  label,\n  .label {\n    font-size: 12px;\n  }\n}\n@container (max-width: 350px) {\n  section {\n    padding: 15px 10px;\n  }\n  .grid:not(.target) {\n    grid-template-columns: 1fr;\n  }\n  h1 {\n    font-size: 15px;\n  }\n  .logo {\n    display: none;\n  }\n  .actions {\n    margin-left: 0;\n  }\n}\n\n.card [hidden] {\n  display: none;\n}\n';

  // browser/view.ts
  function icon(path, size = 16) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
  }
  var down = icon("m6 9 6 6 6-6", 14);
  var options = (id, label, items) => `
  <label>${label}<span class="field"><span id="${id}Icon" class="coin" aria-hidden="true"></span>
  <select id="${id}">${items}</select><span class="chevron">${down}</span></span></label>`;
  function field(id, label, unit, value = "", action = "") {
    return `<div><div class="row"><label for="${id}">${label}</label>${action}</div>
    <div class="field"><input type="number" step="any" min="0" inputmode="decimal" id="${id}" value="${value}"><span class="unit">${unit}</span></div></div>`;
  }
  var mode = (id, a, b) => `
<div class="toggle" role="group" aria-label="${id}"><button id="${a.toLowerCase()}" aria-pressed="true">${a}</button><button id="${b.toLowerCase()}" aria-pressed="false">${b}</button></div>`;
  var template = `<style>${style_default}</style>
<div class="card">
<header>
  <div class="inline"><div class="logo">${icon("M4 19V12M10 19V7M16 19V11M22 19V3", 21)}</div><h1>Perp liquidation calculator</h1></div>
  <div class="actions"><span id="status" class="source" role="status">Sample data</span>
    <button id="refresh" title="Refresh snapshot" aria-label="Refresh snapshot">${icon("M20 5v6h-6M4 19v-6h6M20 11a8 8 0 0 0-15-3M4 13a8 8 0 0 0 15 3")}</button>
    <button id="theme" title="Switch theme" aria-label="Switch theme"></button>
  </div>
</header>
<main>
<section class="setup">
  <div class="row"><h2>Position setup</h2><button id="reset">${icon("M3 5v6h6M3 11a9 9 0 1 1 3 8", 15)}Reset</button></div>
  <div class="grid">
    ${options("exchange", "Exchange", exchanges.map((id) => `<option value="${id}">${markets[id].name}</option>`).join(""))}
    ${options("symbol", "Asset", symbols.map((id) => `<option value="${id}">${id}</option>`).join(""))}
  </div>
  <div class="grid">
    <div><span class="label">Direction</span>
      <div class="toggle" role="group" aria-label="Direction">
        <button id="long" aria-pressed="true">${icon("M5 19 19 5M6 5h13v13")}Long</button>
        <button id="short" aria-pressed="false">${icon("M5 5 19 19M6 19h13V6")}Short</button>
      </div>
    </div>
    <div><span class="label">Margin mode</span>${mode("Margin mode", "Isolated", "Cross")}</div>
  </div>
  <div class="grid">
    ${field("entry", "Entry price", "USD", "", '<button class="mini" id="mark">Use mark</button>')}
    ${field("amount", "Position size", `<button id="unit" title="Switch between notional and asset units" aria-label="Switch size unit"><span id="currency">USD</span>${icon("M4 8h16l-4-4M20 16H4l4 4", 14)}</button>`, "10000")}
  </div>
  <div id="wallet" hidden>${field("extra", "Extra wallet margin", "USD", "0")}</div>
  <div>
    <div class="row"><label for="leverage">Leverage</label><output id="leverageValue" for="leverage"></output></div>
    <input id="leverage" min="1" max="125" value="10" step="1" type="range">
    <div class="row" id="ticks"></div>
  </div>
  <div class="grid">
    ${field("mmr", "Maintenance", "%", "", '<button class="mini" id="auto" title="Use automatic tier">Auto</button>')}
    ${field("fee", "Taker fee", "bps", "5")}
  </div>
</section>
<section class="results">
  <div aria-live="polite">
    <h2 class="estimate inline">${icon("M12 3 2 20h20L12 3ZM12 10v4m0 3v.1", 17)}Estimated liquidation price</h2>
    <output id="liq"></output>
    <div id="distance" class="inline"><span id="pct"></span><span id="distanceUsd"></span><span>from mark</span></div>
    <p id="warning" role="alert" hidden></p>
  </div>
  <div id="bar"></div>
  <div class="stats">
    <div class="statline">Initial margin<b id="initial"></b></div>
    <div class="statline">Maintenance margin<b id="maintenance"></b></div>
  </div>
  <div class="grid target">
    ${field("target", "Target price", "USD")}
    <div><span class="label">Net PnL at target</span><output id="pnl"></output></div>
  </div>
</section>
</main>
<footer><details><summary>Calculation notes \xB7 <span id="source"></span></summary>
<p>Estimates for one linear perpetual. Dollar amounts treat USD and stablecoin quotes at par. Margin rates apply progressively at mark value unless you set a flat rate. Select Auto to restore the schedule. Cross adds only the extra wallet margin shown.</p>
<p>Liquidation reserves a closing fee. Bankruptcy excludes fees. Target PnL includes both taker fees and assumes the trade survives to target. Funding, slippage, other positions and venue-specific rules can change actual results.</p>
</details></footer>
</div>`;
  var money = (n) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
  function priceBar(entry, mark, liq, bankruptcy, long) {
    const min = Math.min(entry, mark, liq, bankruptcy);
    const span = Math.max(entry, mark, liq, bankruptcy) - min || 1;
    const x = (value) => 40 + (value - min) / span * 320;
    const level = (label, value, color) => `<div style="color:var(--${color})">${label}<b>${money(value)}</b></div>`;
    const top = long ? [level("Liquidation", liq, "danger"), level("Entry", entry, "blue")] : [level("Entry", entry, "blue"), level("Liquidation", liq, "danger")];
    const bottom = long ? [level("Bankruptcy", bankruptcy, "muted"), level("Mark", mark, "accent")] : [level("Mark", mark, "accent"), level("Bankruptcy", bankruptcy, "muted")];
    const pin = (value, color, above, left) => {
      const y = above ? 4 : 62;
      const px = x(value);
      return `<path d="M${left ? 42 : 358} ${y} L${px} ${above ? 19 : 47} V33" fill="none" stroke="var(--${color})" stroke-width="1.4"/>
    <circle cx="${px}" cy="33" r="${above ? 6 : 3}" fill="var(--${color})" stroke="var(--field)" stroke-width="1.5"/>`;
    };
    return `<div class="levels">${top.join("")}</div>
  <svg viewBox="0 0 400 66" preserveAspectRatio="none" role="img" aria-label="Price levels from low to high">
    <rect x="0" y="30" width="400" height="6" rx="3" fill="var(--edge)"/>
    <rect x="${long ? 0 : x(liq)}" y="30" width="${long ? x(liq) : 400 - x(liq)}" height="6" rx="3" fill="var(--danger)"/>
    <rect x="${Math.min(x(liq), x(mark))}" y="30" width="${Math.abs(x(mark) - x(liq))}" height="6" fill="var(--accent)" opacity=".8"/>
    ${Array.from({ length: 41 }, (_, i) => `<path d="M${i * 10} 22v${i % 5 === 0 ? 22 : 14}" stroke="var(--field)" opacity=".6"/>`).join("")}
    ${pin(liq, "danger", true, long)}${pin(entry, "blue", true, !long)}${pin(bankruptcy, "muted", false, long)}${pin(mark, "accent", false, !long)}
  </svg>
  <div class="levels">${bottom.join("")}</div>`;
  }

  // browser/widget.ts
  var PerpLiquidationCalculator = class extends HTMLElement {
    constructor() {
      super();
      __publicField(this, "root", this.attachShadow({ mode: "open" }));
      __publicField(this, "quote", sample("binance", "BTC"));
      __publicField(this, "request");
      __publicField(this, "mounted", false);
      __publicField(this, "long", true);
      __publicField(this, "cross", false);
      __publicField(this, "usd", true);
      __publicField(this, "followMark", true);
      __publicField(this, "autoRate", true);
      __publicField(this, "autoTarget", true);
      this.root.innerHTML = template;
      this.field("exchange").value = "binance";
      this.field("symbol").value = "BTC";
      this.root.addEventListener("input", (event) => {
        const id = event.target.id;
        if (id === "exchange" || id === "symbol") return;
        if (id === "entry") this.followMark = false;
        if (id === "target") this.autoTarget = false;
        if (id === "mmr") this.autoRate = false;
        this.render();
      });
      for (const id of ["exchange", "symbol"]) {
        this.el(id).onchange = () => {
          this.followMark = this.autoRate = this.autoTarget = true;
          this.load();
        };
      }
      for (const id of ["long", "short", "cross", "isolated", "auto", "mark"]) {
        this.el(id).onclick = () => {
          if (id === "long" || id === "short") this.long = id === "long";
          if (id === "cross" || id === "isolated") this.cross = id === "cross";
          if (id === "auto") this.autoRate = true;
          if (id === "mark") this.followMark = true;
          this.render();
        };
      }
      this.el("unit").onclick = () => {
        const entry = this.num("entry");
        if (!(entry > 0)) return;
        this.set("amount", this.num("amount") * (this.usd ? 1 / entry : entry));
        this.usd = !this.usd;
        this.render();
      };
      this.el("theme").onclick = () => this.setAttribute("theme", this.getAttribute("theme") === "light" ? "dark" : "light");
      this.el("refresh").onclick = () => this.load(true);
      this.el("reset").onclick = () => {
        this.followMark = this.autoRate = this.autoTarget = this.long = this.usd = true;
        this.cross = false;
        for (const [id, value] of Object.entries({ amount: 1e4, leverage: 10, extra: 0, fee: 5 }))
          this.set(id, value);
        this.render();
      };
    }
    el(id) {
      return this.root.getElementById(id);
    }
    field(id) {
      return this.el(id);
    }
    num(id) {
      const value = this.field(id).value;
      return value === "" ? NaN : Number(value);
    }
    set(id, value) {
      this.field(id).value = String(Number(value.toFixed(8)));
    }
    text(id, value) {
      this.el(id).textContent = value;
    }
    connectedCallback() {
      this.mounted = true;
      this.themeIcon();
      this.load();
    }
    disconnectedCallback() {
      this.mounted = false;
      this.request?.abort();
    }
    attributeChangedCallback(name) {
      if (!this.mounted) return;
      if (name === "theme") this.themeIcon();
      else this.load();
    }
    themeIcon() {
      this.el("theme").innerHTML = icon(
        this.getAttribute("theme") === "light" ? "M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z" : "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
        18
      );
    }
    async load(refresh = false) {
      this.request?.abort();
      const request = new AbortController();
      this.request = request;
      const exchange = this.field("exchange").value;
      const symbol = this.field("symbol").value;
      const endpoint = this.getAttribute("endpoint");
      this.el("refresh").hidden = !endpoint;
      this.el("status").dataset.live = "false";
      if (!refresh) this.quote = sample(exchange, symbol);
      this.text("status", endpoint ? "Updating\u2026" : "Sample data");
      this.render();
      if (!endpoint) return;
      const timer = setTimeout(() => request.abort(), 12e3);
      try {
        const url = new URL(endpoint, document.baseURI);
        url.search = new URLSearchParams({ exchange, symbol }).toString();
        const response = await fetch(url, {
          signal: request.signal,
          credentials: "omit",
          cache: "no-store"
        });
        if (!response.ok) throw new Error();
        const data = (await response.json()).quotes[0];
        if (this.request !== request || !this.isConnected) return;
        if (data.exchange !== exchange || data.symbol !== symbol || !Number.isFinite(data.markPrice) || data.markPrice <= 0 || !data.tiers?.length)
          throw new Error();
        this.quote = data;
        this.el("status").dataset.live = "true";
        this.text("status", "Live snapshot");
      } catch {
        if (this.request !== request || !this.isConnected) return;
        this.quote = sample(exchange, symbol);
        this.text("status", "Offline \xB7 sample data");
      } finally {
        clearTimeout(timer);
      }
      this.render();
    }
    slider(limit) {
      const slider = this.field("leverage");
      slider.max = String(limit);
      if (this.num("leverage") > limit) this.set("leverage", limit);
      const value = this.num("leverage");
      this.text("leverageValue", `${value}\xD7`);
      slider.style.setProperty("--progress", `${(value - 1) / Math.max(1, limit - 1) * 100}%`);
      const ticks = this.el("ticks");
      if (ticks.dataset.limit === slider.max) return;
      ticks.dataset.limit = slider.max;
      ticks.replaceChildren();
      const count = Math.min(limit - 1, 5);
      for (let i = 0; i <= count; i++) {
        const n = i ? Math.round(limit * i / count) : 1;
        const button = document.createElement("button");
        button.textContent = `${n}\xD7`;
        button.onclick = () => {
          this.set("leverage", n);
          this.render();
        };
        ticks.append(button);
      }
    }
    render() {
      const { markPrice: mark, symbol, exchange, tiers, tierSource, maxLeverage } = this.quote;
      this.el("exchangeIcon").innerHTML = exchange === "binance" ? '<svg viewBox="0 0 24 24" fill="#f3ba2f"><path d="M12 0 5 7l3 3 4-4 4 4 3-3ZM0 12l3-3 3 3-3 3Zm9 0 3-3 3 3-3 3Zm9 0 3-3 3 3-3 3ZM5 17l3-3 4 4 4-4 3 3-7 7Z"/></svg>' : exchange[0].toUpperCase();
      this.el("exchangeIcon").style.background = exchange === "binance" ? "transparent" : "var(--edge)";
      this.el("symbolIcon").style.cssText = `color:white;background:${{ BTC: "#f7931a", ETH: "#627eea", SOL: "#7055c7" }[symbol]}`;
      this.text("symbolIcon", { BTC: "\u20BF", ETH: "\u2666", SOL: "\u224B" }[symbol]);
      this.text("currency", this.usd ? "USD" : symbol);
      for (const [id, pressed] of Object.entries({
        long: this.long,
        short: !this.long,
        cross: this.cross,
        isolated: !this.cross
      })) {
        this.el(id).setAttribute("aria-pressed", String(pressed));
      }
      this.el("wallet").hidden = !this.cross;
      if (this.followMark) this.set("entry", mark);
      const entry = this.num("entry");
      if (this.autoTarget)
        this.set("target", Math.round(entry * (this.long ? 1.05 : 0.95) * 100) / 100);
      const amount = this.num("amount");
      const tier = tierAt(tiers, (this.usd ? amount / entry : amount) * mark);
      this.slider(Math.max(1, Math.floor(Math.min(tier.maxLeverage, maxLeverage ?? Infinity))));
      if (this.autoRate) this.set("mmr", tier.mmr * 100);
      this.text("auto", this.autoRate ? "Auto" : "Restore");
      this.text(
        "source",
        !this.autoRate ? "Manual rate" : tierSource === "sdk" ? "SDK margin data" : "Illustrative tiers"
      );
      const warning = this.el("warning");
      warning.hidden = true;
      try {
        const data = calculate({
          entry,
          mark,
          leverage: this.num("leverage"),
          target: this.num("target"),
          side: this.long ? "long" : "short",
          mode: this.cross ? "cross" : "isolated",
          extraMargin: this.cross ? this.num("extra") : 0,
          ...this.usd ? { notional: amount } : { size: amount },
          tiers,
          mmr: this.autoRate ? void 0 : this.num("mmr") / 100,
          feeBps: this.num("fee")
        });
        this.text("liq", money(data.liquidationPrice));
        this.el("distance").hidden = false;
        this.text("pct", `${data.distancePct.toFixed(2)}%`);
        this.text("distanceUsd", money(data.distanceUsd));
        this.text("initial", money(data.initialMargin));
        this.text("maintenance", money(data.maintenanceMargin));
        const pnl = data.targetPnl ?? 0;
        this.el("pnl").style.color = pnl >= 0 ? "var(--accent)" : "var(--danger)";
        this.text("pnl", (pnl > 0 ? "+" : "") + money(pnl));
        this.el("bar").innerHTML = priceBar(
          entry,
          mark,
          data.liquidationPrice,
          data.bankruptcyPrice,
          this.long
        );
        if (data.distanceUsd <= 0 || data.liquidationPrice === 0) {
          warning.hidden = false;
          warning.textContent = data.distanceUsd <= 0 ? "Mark has reached the liquidation threshold." : "No positive liquidation price in this model.";
        }
      } catch (error) {
        warning.hidden = false;
        warning.textContent = error instanceof Error ? error.message : "Check inputs";
        for (const id of ["liq", "initial", "maintenance", "pnl"]) this.text(id, "\u2014");
        this.el("distance").hidden = true;
        this.el("bar").replaceChildren();
      }
    }
  };
  __publicField(PerpLiquidationCalculator, "observedAttributes", ["theme", "endpoint"]);
  if (!customElements.get("perp-liquidation-calculator"))
    customElements.define("perp-liquidation-calculator", PerpLiquidationCalculator);
})();
