/* ============================================================
   SANSAD — The Mock House
   Introduce a bill, sit in the Chair, rule on points of procedure,
   negotiate the numbers, watch the division and follow the Bill
   through both Houses to assent. Also: a Process Explorer and a
   "run the day's sitting" order-of-business game.
   Self-contained; content is English.
   ============================================================ */

const SansadHouse = (function () {
  "use strict";

  const STORE_KEY = "sansad.house.v1";
  let root = null;
  let tab = "bill";            // bill | explore | sitting
  let st = null;               // bill session state
  let exploreType = "ordinary";
  let record = { passed: 0, best: 0 };
  let sitting = null;

  try {
    const r = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (r) record = { passed: r.passed | 0, best: r.best | 0 };
  } catch (_) { /* ignore */ }
  const save = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(record)); } catch (_) { /* ignore */ } };

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const HOUSES = {
    LS: { name: "Lok Sabha", total: 543, majority: 272, chair: "Speaker", present: 0.94 },
    RS: { name: "Rajya Sabha", total: 245, majority: 123, chair: "Chairman (Vice-President)", present: 0.93 },
    JOINT: { name: "Joint Sitting", total: 788, majority: 395, chair: "Speaker", present: 0.92 }
  };
  const other = (h) => (h === "LS" ? "RS" : "LS");

  /* ---------------- bill types and their journeys ---------------- */
  const TYPES = {
    ordinary: {
      label: "Ordinary Bill", art: "Art. 107–108, 111",
      blurb: "Either House. Simple majority. A deadlock can go to a joint sitting.",
      titles: ["The Digital Privacy Bill", "The Urban Water Security Bill", "The School Nutrition Bill"],
      origin: true
    },
    money: {
      label: "Money Bill", art: "Art. 109–110, 117",
      blurb: "Lok Sabha only. Rajya Sabha can only recommend, within 14 days.",
      titles: ["The Appropriation (No. 2) Bill", "The Taxation Laws (Amendment) Bill", "The Finance Bill"],
      origin: false
    },
    amendment: {
      label: "Constitution Amendment", art: "Art. 368",
      blurb: "Either House. Special majority in both Houses, and sometimes the States.",
      titles: ["The Constitution (Amendment) Bill on One Nation One Election", "The Constitution (Amendment) Bill on Delimitation", "The Constitution (Amendment) Bill on Right to Health"],
      origin: true
    }
  };

  /* A stage: kind = prompt | negotiate | event | vote | auto */
  function journey(type, origin) {
    const a = origin, b = other(origin);
    if (type === "money") {
      return [
        { k: "prompt", h: "LS", t: "Introduction", art: "Art. 117(1)", scene: "The Finance Minister rises to introduce the Bill in the Lok Sabha.",
          q: "What is required before a Money Bill can be introduced, and in which House?",
          o: ["Prior recommendation of the President, in the Lok Sabha only", "Leave of the Rajya Sabha, in either House", "Approval of the Supreme Court, in the Lok Sabha", "Nothing — any member may introduce it in either House"], c: 0,
          why: "Article 117(1): a Money Bill may be introduced only in the Lok Sabha and only on the President's recommendation.",
          ex: "Only the Lok Sabha, and only on the President's recommendation." },
        { k: "prompt", h: "LS", t: "Speaker's certificate", art: "Art. 110(3)", scene: "The Opposition argues it is not really a Money Bill.",
          q: "Who decides whether a Bill is a Money Bill?",
          o: ["The Speaker of the Lok Sabha — and the decision is final", "The Supreme Court", "The Rajya Sabha Chairman", "The President"], c: 0,
          why: "Article 110(3): if any question arises, the Speaker's decision is final. That certificate is endorsed on the Bill.",
          ex: "The Speaker certifies it a Money Bill. The decision is final." },
        { k: "event", h: "LS", t: "Disorder in the House", art: "Rules 373–375", ex: "The Chair keeps order so the House can work." },
        { k: "prompt", h: "LS", t: "Consideration", art: "Art. 117, 110", scene: "A member moves an amendment that would increase expenditure.",
          q: "How should the Chair treat the amendment?",
          o: ["It needs the President's recommendation — otherwise it is out of order", "Allow it by voice vote", "Refer it to the Rajya Sabha", "Allow it if the Opposition agrees"], c: 0,
          why: "Amendments that increase expenditure or alter taxation need the President's recommendation, as the Bill itself does.",
          ex: "Amendments are limited; only cuts or those recommended by the President are in order." },
        { k: "vote", h: "LS", t: "Third reading — Lok Sabha", art: "Art. 109", rule: "simple", base: 0.57 },
        { k: "prompt", h: "RS", t: "Rajya Sabha — 14 days", art: "Art. 109(2)–(5)", scene: "The Bill reaches the Rajya Sabha.",
          q: "What can the Rajya Sabha do with a Money Bill?",
          o: ["Return it with recommendations within 14 days — it cannot reject or amend it", "Reject it outright", "Amend it by simple majority", "Hold it for six months"], c: 0,
          why: "Article 109: the Rajya Sabha has 14 days to make recommendations. The Lok Sabha may accept or reject them, and the Bill is deemed passed either way.",
          ex: "RS may only recommend. After 14 days the Bill is deemed passed by both Houses." },
        { k: "prompt", h: "LS", t: "Recommendations considered", art: "Art. 109(3)–(5)", scene: "The Rajya Sabha returns three recommendations.",
          q: "What does the Lok Sabha do with them?",
          o: ["Accepts or rejects each one; the Bill is then deemed passed by both Houses", "Must accept all of them", "Sends the Bill to a joint sitting", "Starts the Bill again from introduction"], c: 0,
          why: "The Lok Sabha is not bound by the recommendations. Joint sittings are not available for Money Bills.",
          ex: "Lok Sabha decides; no joint sitting for a Money Bill." },
        { k: "prompt", h: "PRES", t: "Presidential assent", art: "Art. 111", scene: "The Bill goes to Rashtrapati Bhavan.",
          q: "What can the President do with a Money Bill?",
          o: ["Give assent or withhold it — but cannot return it for reconsideration", "Return it once for reconsideration", "Send it to the Supreme Court", "Veto it permanently"], c: 0,
          why: "The power to return a Bill with a message applies to Bills other than Money Bills. In practice assent follows.",
          ex: "Assent, and the Bill becomes an Act. A Money Bill cannot be sent back." }
      ];
    }
    if (type === "amendment") {
      return [
        { k: "prompt", h: a, t: "Introduction", art: "Art. 368(2)", scene: "A senior Minister seeks leave to introduce the Bill in the " + HOUSES[a].name + ".",
          q: "Does a Constitution Amendment Bill need the President's prior recommendation?",
          o: ["No — it can be introduced in either House without it", "Yes, always", "Only in the Lok Sabha", "Only the Speaker's consent is needed"], c: 0,
          why: "Article 368(2): the Bill may be introduced in either House. No prior sanction is required.",
          ex: "Either House can begin it. No prior recommendation." },
        { k: "negotiate", h: a, t: "Build the numbers", art: "Art. 368(2)", ex: "Amendments need far more than the Government's own votes." },
        { k: "prompt", h: a, t: "Clause-by-clause", art: "Rules of Procedure", scene: "Amendments to the clauses are moved.",
          q: "How must the final question on a Constitution Amendment Bill be put?",
          o: ["By division, with votes recorded, so the special majority can be counted", "By voice vote", "By a show of hands", "By the Speaker's own assessment"], c: 0,
          why: "A special majority must be demonstrated, so a division (recorded votes) is mandatory — a voice vote cannot show it.",
          ex: "Division with recorded votes — the special majority has to be counted." },
        { k: "event", h: a, t: "Disorder in the House", art: "Rules 373–375", ex: "The Chair keeps order so the House can work." },
        { k: "vote", h: a, t: "Vote — " + HOUSES[a].name, art: "Art. 368(2)", rule: "special", base: a === "LS" ? 0.58 : 0.52 },
        { k: "prompt", h: b, t: "Other House", art: "Art. 368(2)", scene: "The Bill goes to the " + HOUSES[b].name + ".",
          q: "If the two Houses disagree on a Constitution Amendment Bill, what happens?",
          o: ["It fails — a joint sitting cannot be summoned for it", "A joint sitting decides by simple majority", "The Lok Sabha view prevails", "The President decides"], c: 0,
          why: "Article 108 joint sittings do not apply to Constitution Amendment Bills. Each House must pass it separately by the special majority.",
          ex: "No joint sitting. Both Houses must pass it by special majority." },
        { k: "vote", h: b, t: "Vote — " + HOUSES[b].name, art: "Art. 368(2)", rule: "special", base: b === "LS" ? 0.58 : 0.52 },
        { k: "prompt", h: "STATES", t: "Ratification by States", art: "Art. 368(2) proviso", scene: "The Bill touches the federal structure.",
          q: "When must State Legislatures ratify an amendment?",
          o: ["If it affects federal provisions — by at least half of the States", "Always, by all States", "Never", "Only if the Rajya Sabha asks"], c: 0,
          why: "Changes to listed federal matters (e.g. representation of States, the Seventh Schedule, Art. 368 itself) need ratification by at least half the State Legislatures.",
          ex: "Federal changes need half of the States to agree." },
        { k: "prompt", h: "PRES", t: "Presidential assent", art: "Art. 368(2)", scene: "The amended Bill reaches the President.",
          q: "Can the President return a Constitution Amendment Bill for reconsideration?",
          o: ["No — the President must give assent", "Yes, once", "Yes, any number of times", "Only the Supreme Court can advise"], c: 0,
          why: "Article 368(2): upon assent the Constitution stands amended. After the 24th Amendment the President must give assent.",
          ex: "Assent is compulsory and the Constitution stands amended." }
      ];
    }
    return [
      { k: "prompt", h: a, t: "First reading", art: "Art. 107", scene: "The Minister rises to introduce the Bill in the " + HOUSES[a].name + ".",
        q: "What must the Chair do first?",
        o: ["Put the question that leave be granted to introduce the Bill, and obtain the House's leave", "Order it to be voted straight away", "Send it to the President", "Wait for the other House to approve it"], c: 0,
        why: "Introduction needs the leave of the House. The Chair puts the question, and if leave is granted the Bill is introduced and published in the Gazette.",
        ex: "The House grants leave. The Bill is introduced and published." },
      { k: "negotiate", h: a, t: "Floor management", art: "Parliamentary practice", ex: "Government and Opposition agree on how and when the Bill is taken up." },
      { k: "prompt", h: a, t: "Committee stage", art: "Rules of Procedure", scene: "Members demand the Bill be referred to a Committee.",
        q: "Who can refer a Bill to a Department-related Standing Committee?",
        o: ["The Speaker (or the Rajya Sabha Chairman) — it is not compulsory", "Only the Minister", "Only the President", "It is automatic for every Bill"], c: 0,
        why: "The presiding officer may refer a Bill to a Standing Committee for scrutiny; referral is at the Chair's discretion.",
        ex: "The Chair may refer it for detailed examination. Not mandatory." },
      { k: "prompt", h: a, t: "Clause-by-clause", art: "Rules of Procedure", scene: "An amendment to clause 3 is moved.",
        q: "How is an amendment decided?",
        o: ["The Chair puts it to a voice vote; if a division is demanded, votes are recorded", "Only the Minister may accept amendments", "By lot", "By the Opposition leader"], c: 0,
        why: "Each clause and amendment is put to the House. A voice vote decides unless a division is demanded and the Chair allows it.",
        ex: "Each clause and amendment is put to the question." },
      { k: "event", h: a, t: "Disorder in the House", art: "Rules 373–375", ex: "The Chair keeps order so the House can work." },
      { k: "vote", h: a, t: "Third reading — " + HOUSES[a].name, art: "Art. 100(1)", rule: "simple", base: a === "LS" ? 0.56 : 0.5 },
      { k: "prompt", h: b, t: "Other House", art: "Art. 107(2)", scene: "The Bill passed by the " + HOUSES[a].name + " reaches the " + HOUSES[b].name + ".",
        q: "What happens when a Bill passed by one House reaches the other?",
        o: ["It is laid on the Table and taken up for consideration — no fresh leave to introduce is needed", "It must be introduced again with leave", "It lapses", "It goes straight to the President"], c: 0,
        why: "A Bill passed by one House is transmitted to the other. It is laid and proceeds through the same stages without a fresh introduction.",
        ex: "The second House takes it through the same stages." },
      { k: "vote", h: b, t: "Third reading — " + HOUSES[b].name, art: "Art. 107–108", rule: "simple", base: b === "LS" ? 0.56 : 0.47, joint: true },
      { k: "prompt", h: "PRES", t: "Presidential assent", art: "Art. 111", scene: "The Bill reaches the President.",
        q: "The President returns the Bill with suggestions. What now?",
        o: ["If both Houses pass it again, with or without changes, the President must assent", "The Bill dies", "The President's suggestions bind the House", "It goes to a joint sitting"], c: 0,
        why: "Article 111: the President may return a Bill (other than a Money Bill) for reconsideration once. If passed again, assent cannot be withheld.",
        ex: "Assent — or a single return for reconsideration. Then assent is compulsory." }
    ];
  }

  /* ---- order-in-the-House event ---- */
  const EVENT = {
    scene: "Members rush into the Well with placards and slogans. The business of the House cannot proceed.",
    q: "What should the Chair do?",
    o: ["Call for order, warn the members and — if they persist — name them under Rules 373–374", "Adjourn the House for the day at once", "Ignore it and put the question amid the noise", "Order the marshals to remove every Opposition member"], c: 0,
    why: "The Chair first appeals for order and directs members to their seats (Rule 373). Persistent disregard can lead to naming and suspension (Rules 374, 374A). Adjournment under Rule 375 is for grave disorder and a last resort."
  };

  /* ---- floor-management / negotiation options ---- */
  function negotiateOptions(type) {
    if (type === "amendment") {
      return [
        { l: "Call an all-party meeting", d: "Consult every party's floor leader before taking the Bill up.", delta: 0.10, good: true, why: "Constitutional change needs cross-party support. Consultation raises it." },
        { l: "Refer to a Joint Parliamentary Committee", d: "Let a JPC study it and report.", delta: 0.07, good: true, why: "A JPC builds consensus and scrutiny, at the cost of time." },
        { l: "Issue a three-line whip only", d: "Order your own MPs to vote.", delta: 0.0, good: false, why: "Your own bloc is not enough for a two-thirds majority." },
        { l: "Rush it through in one day", d: "Take it up before the Opposition can organise.", delta: -0.08, good: false, why: "Hasty handling hardens opposition and draws walkouts." }
      ];
    }
    return [
      { l: "Hold a Business Advisory Committee meeting", d: "Agree time for debate with all parties.", delta: 0.05, good: true, why: "Allocating time builds goodwill and legitimacy." },
      { l: "Issue a whip to your members", d: "Ensure your MPs are present and vote together.", delta: 0.04, good: true, why: "A whip secures your own numbers on the day." },
      { l: "Skip the debate, push the vote", d: "Move straight to division.", delta: -0.06, good: false, why: "Skipping debate costs support among undecided members." },
      { l: "Ignore the Opposition's demands", d: "Proceed as planned.", delta: -0.02, good: false, why: "Ignoring demands shrinks the margin and invites disruption." }
    ];
  }

  /* ---------------- division maths ---------------- */
  function noise(seedStr) {
    let h = 7; for (let i = 0; i < seedStr.length; i++) h = (h * 31 + seedStr.charCodeAt(i)) | 0;
    return ((h & 0xffff) / 0xffff - 0.5) * 0.03;
  }
  function division(stage, houseKey) {
    const H = HOUSES[houseKey];
    const present = Math.round(H.total * H.present);
    const abstain = Math.round(present * 0.03);
    const voters = present - abstain;
    let s = (stage.base || 0.55) + (st.capital - 50) * 0.002 + st.bonus + noise(st.bill.title + stage.t);
    if (houseKey === "JOINT") s = 0.6 + (st.capital - 50) * 0.001 + st.bonus * 0.5;
    s = clamp(s, 0.2, 0.9);
    const ayes = Math.round(voters * s);
    const noes = voters - ayes;
    let pass, need;
    if (stage.rule === "special") {
      pass = ayes >= H.majority && ayes * 3 >= (ayes + noes) * 2;
      need = "Needs " + H.majority + "+ (a majority of the whole House) and two-thirds of those voting (" + Math.ceil((ayes + noes) * 2 / 3) + ")";
    } else {
      pass = ayes > noes;
      need = "Needs a simple majority of members present and voting (" + (Math.floor((ayes + noes) / 2) + 1) + ")";
    }
    return { ayes, noes, abstain, present, absent: H.total - present, pass, need, total: H.total, houseKey };
  }

  /* chamber seating chart, animated reveal */
  const seatCache = {};
  function layout(total) {
    if (seatCache[total]) return seatCache[total];
    const rows = total > 600 ? 13 : total > 400 ? 11 : 8;
    const rMin = 64, rMax = 214;
    const radii = [];
    for (let i = 0; i < rows; i++) radii.push(rMin + (rMax - rMin) * (i / (rows - 1)));
    const sum = radii.reduce((x, y) => x + y, 0);
    const seats = [];
    let left = total;
    radii.forEach((r, i) => {
      const n = i === rows - 1 ? left : Math.round(total * r / sum);
      left -= n;
      for (let j = 0; j < n; j++) {
        const ang = Math.PI * (1 - (j + 0.5) / n);
        seats.push({ x: 240 + r * Math.cos(ang), y: 232 - r * Math.sin(ang), a: ang });
      }
    });
    seats.sort((p, q) => q.a - p.a);   // left to right sweep
    seatCache[total] = seats;
    return seats;
  }
  function chamberSVG(div, reveal) {
    const seats = layout(div.total);
    const order = [];
    for (let i = 0; i < div.ayes; i++) order.push("a");
    for (let i = 0; i < div.noes; i++) order.push("n");
    for (let i = 0; i < div.abstain; i++) order.push("x");
    while (order.length < seats.length) order.push("g");
    // interleave so colours spread across the arc
    const s = seats.map((p, i) => {
      const k = order[Math.floor(i * order.length / seats.length)];
      return `<circle class="hs-seat ${reveal ? "on " : ""}${k}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${div.total > 600 ? 3.1 : 4}" style="--d:${(i * 1.3 / seats.length).toFixed(2)}s"/>`;
    }).join("");
    return `<svg viewBox="0 0 480 250" role="img" aria-label="Division in the ${esc(HOUSES[div.houseKey].name)}">${s}<rect x="200" y="238" width="80" height="9" rx="3" class="hs-desk"/></svg>`;
  }

  /* ---------------- render helpers ---------------- */
  const tabs = () => `<div class="hs-tabs" role="tablist">
      <button class="hs-tab${tab === "bill" ? " is-active" : ""}" data-tab="bill">📜 Pass a bill</button>
      <button class="hs-tab${tab === "sitting" ? " is-active" : ""}" data-tab="sitting">⏰ Run the sitting</button>
      <button class="hs-tab${tab === "explore" ? " is-active" : ""}" data-tab="explore">🧭 Process explorer</button>
      <span class="hs-rec">Bills passed: <b>${record.passed}</b> · Best: <b>${record.best}</b></span>
    </div>`;

  function render() {
    if (!root) return;
    let body = "";
    if (tab === "explore") body = renderExplore();
    else if (tab === "sitting") body = renderSitting();
    else body = renderBill();
    root.innerHTML = tabs() + body;
  }

  /* ---- Pass-a-bill ---- */
  function newBill() { st = null; tab = "bill"; render(); }

  function renderBill() {
    if (!st) return renderDraft();
    if (st.done) return renderResult();
    return renderStage();
  }

  function renderDraft() {
    const d = draft;
    let h = `<div class="hs-card"><span class="hs-kick">Step 1 · Introduce a bill</span>
      <h3>Draft your Bill</h3>
      <p class="hs-lede">You are the Government's business manager <em>and</em> the presiding officer. Choose what kind of Bill to move, then steer it through Parliament — ruling from the Chair, building the numbers, and facing the division.</p>
      <div class="hs-types">`;
    Object.keys(TYPES).forEach((k) => {
      const t = TYPES[k];
      h += `<button class="hs-type${d.type === k ? " is-active" : ""}" data-type="${k}"><b>${t.label}</b><i>${t.art}</i><span>${t.blurb}</span></button>`;
    });
    h += `</div>`;
    if (TYPES[d.type].origin) {
      h += `<div class="hs-row"><span>Introduce in</span>
        <button class="hs-chip${d.origin === "LS" ? " is-active" : ""}" data-origin="LS">Lok Sabha</button>
        <button class="hs-chip${d.origin === "RS" ? " is-active" : ""}" data-origin="RS">Rajya Sabha</button>
        <small>${d.origin === "RS" ? "The Government has fewer seats here — expect a tougher vote." : "The Government usually commands this House."}</small></div>`;
    } else {
      h += `<div class="hs-row"><span>Introduce in</span><button class="hs-chip is-active" disabled>Lok Sabha only</button></div>`;
    }
    h += `<div class="hs-row hs-titles"><span>Title</span>`;
    TYPES[d.type].titles.forEach((t, i) => { h += `<button class="hs-chip${d.titleIdx === i ? " is-active" : ""}" data-title="${i}">${esc(t)}</button>`; });
    h += `</div>
      <div class="hs-actions"><button class="btn btn-gold" data-act="start">Introduce the Bill</button></div></div>`;
    return h;
  }
  let draft = { type: "ordinary", origin: "LS", titleIdx: 0 };

  function startBill() {
    const type = draft.type;
    const origin = TYPES[type].origin ? draft.origin : "LS";
    const title = TYPES[type].titles[draft.titleIdx] || TYPES[type].titles[0];
    st = { bill: { type, origin, title }, stages: journey(type, origin), i: 0, capital: 50, bonus: 0, log: [], done: false, answered: null, div: null, outcome: "", rulings: 0, right: 0 };
    render();
    scrollTop();
  }

  function scrollTop() { if (root && root.scrollIntoView) root.scrollIntoView({ behavior: "smooth", block: "start" }); }

  function stageHeader() {
    const s = st.stages[st.i];
    const total = st.stages.length;
    const houseName = s.h === "PRES" ? "Rashtrapati Bhavan" : s.h === "STATES" ? "State Legislatures" : HOUSES[s.h].name;
    const chair = s.h === "PRES" || s.h === "STATES" ? "" : HOUSES[s.h].chair;
    return `<div class="hs-progress"><div class="hs-pbar"><i style="width:${Math.round(st.i / total * 100)}%"></i></div>
        <span>Stage ${st.i + 1} / ${total}</span></div>
      <div class="hs-meta"><span class="hs-pill">${esc(TYPES[st.bill.type].label)}</span><b>${esc(st.bill.title)}</b>
        <span class="hs-cap">Political capital <i><u style="width:${st.capital}%"></u></i> ${st.capital}</span></div>
      <div class="hs-where"><span>${esc(houseName)}</span>${chair ? `<em>You are the ${esc(chair)}</em>` : ""}<small>${esc(s.art || "")}</small></div>`;
  }

  function renderStage() {
    const s = st.stages[st.i];
    let h = `<div class="hs-card">${stageHeader()}<h3>${esc(s.t)}</h3>`;
    if (s.k === "prompt") h += promptUI(s);
    else if (s.k === "event") h += promptUI(Object.assign({ scene: EVENT.scene }, EVENT));
    else if (s.k === "negotiate") h += negotiateUI(s);
    else if (s.k === "vote") h += voteUI(s);
    else if (s.k === "joint") h += voteUI(s);
    h += `</div>`;
    return h;
  }

  function promptUI(p) {
    let h = `<p class="hs-scene">${esc(p.scene || "")}</p><p class="hs-q">${esc(p.q)}</p><div class="hs-opts">`;
    p.o.forEach((o, i) => {
      let cls = "hs-opt";
      if (st.answered !== null) {
        cls += " is-locked";
        if (i === p.c) cls += " is-correct";
        else if (i === st.answered) cls += " is-wrong";
      }
      h += `<button class="${cls}" data-ans="${i}"${st.answered !== null ? " disabled" : ""}><span>${String.fromCharCode(65 + i)}</span>${esc(o)}</button>`;
    });
    h += `</div>`;
    if (st.answered !== null) {
      const ok = st.answered === p.c;
      h += `<div class="hs-fb ${ok ? "good" : "bad"}"><b>${ok ? "Well ruled." : "Not quite."}</b> ${esc(p.why)}</div>
        <div class="hs-actions"><button class="btn btn-gold" data-act="next">Continue</button></div>`;
    }
    return h;
  }

  function negotiateUI(s) {
    const opts = negotiateOptions(st.bill.type);
    let h = `<p class="hs-scene">The numbers matter as much as the rules. How will you prepare the House for the vote?</p><div class="hs-opts">`;
    opts.forEach((o, i) => {
      let cls = "hs-opt";
      if (st.answered !== null) { cls += " is-locked"; if (i === st.answered) cls += o.good ? " is-correct" : " is-wrong"; }
      h += `<button class="${cls}" data-neg="${i}"${st.answered !== null ? " disabled" : ""}><span>${String.fromCharCode(65 + i)}</span><div><b>${esc(o.l)}</b><small>${esc(o.d)}</small></div></button>`;
    });
    h += `</div>`;
    if (st.answered !== null) {
      const o = opts[st.answered];
      h += `<div class="hs-fb ${o.good ? "good" : "bad"}"><b>${o.delta >= 0 ? "Support up" : "Support down"} ${o.delta >= 0 ? "+" : ""}${Math.round(o.delta * 100)} pts.</b> ${esc(o.why)}</div>
        <div class="hs-actions"><button class="btn btn-gold" data-act="next">Continue</button></div>`;
    }
    return h;
  }

  function voteUI(s) {
    const hk = s.h;
    if (!st.div) st.div = division(s, hk);
    const d = st.div;
    let h = `<p class="hs-scene">The Chair puts the question: <em>“That the Bill be passed.”</em> The division bell rings.</p>
      <div class="hs-chamber" data-state="${st.revealed ? "on" : "off"}">${chamberSVG(d, !!st.revealed)}</div>`;
    if (!st.revealed) {
      h += `<div class="hs-actions"><button class="btn btn-gold" data-act="reveal">Call the division</button></div>`;
    } else {
      h += `<div class="hs-tally"><div class="a"><span>Ayes</span><b>${d.ayes}</b></div><div class="n"><span>Noes</span><b>${d.noes}</b></div>
        <div class="x"><span>Abstain</span><b>${d.abstain}</b></div><div class="g"><span>Absent</span><b>${d.absent}</b></div></div>
        <p class="hs-need">${esc(d.need)}</p>
        <div class="hs-fb ${d.pass ? "good" : "bad"}"><b>${d.pass ? "The Ayes have it." : "The Noes have it."}</b> ${d.pass ? "The Bill is passed by the " + esc(HOUSES[hk].name) + "." : voteFailText(s, d)}</div>
        <div class="hs-actions"><button class="btn btn-gold" data-act="next">Continue</button></div>`;
    }
    return h;
  }

  function voteFailText(s, d) {
    if (s.rule === "special") return "It falls short of the special majority required for a Constitution Amendment. The Bill cannot proceed.";
    if (s.joint) return "The Bill is rejected. A deadlock between Houses can be broken by a joint sitting under Article 108.";
    return "The Bill is defeated in the " + HOUSES[s.h].name + ".";
  }

  /* ---- progression ---- */
  function logStage(ok, note) {
    const s = st.stages[st.i];
    st.log.push({ t: s.t, ok, note });
  }

  function answer(i) {
    if (st.answered !== null) return;
    const s = st.stages[st.i];
    const p = s.k === "event" ? EVENT : s;
    st.answered = i;
    st.rulings++;
    const ok = i === p.c;
    if (ok) { st.right++; st.capital = clamp(st.capital + 10, 0, 100); }
    else st.capital = clamp(st.capital - 12, 0, 100);
    logStage(ok, ok ? "Correct ruling" : "Mistaken ruling");
    render();
  }

  function negotiate(i) {
    if (st.answered !== null) return;
    const o = negotiateOptions(st.bill.type)[i];
    st.answered = i;
    st.bonus += o.delta;
    if (o.good) st.capital = clamp(st.capital + 6, 0, 100);
    logStage(o.good, o.good ? "Built support" : "Weakened support");
    render();
  }

  function reveal() {
    st.revealed = true;
    render();
    const s = st.stages[st.i];
    logStage(st.div.pass, st.div.pass ? "Passed" : "Defeated");
    void s;
  }

  function next() {
    const s = st.stages[st.i];
    if (s.k === "vote" && st.div && !st.div.pass) {
      // failed vote: joint sitting possibility for ordinary bills in the second House
      if (s.joint) {
        st.stages.splice(st.i + 1, 0, jointStage(), { k: "vote", h: "JOINT", t: "Joint sitting vote", art: "Art. 108", rule: "simple", base: 0.6 });
      } else {
        return finish(false, s.rule === "special" ? "The Bill failed to secure the special majority." : "The Bill was defeated in the " + HOUSES[s.h].name + ".");
      }
    }
    st.i++;
    st.answered = null; st.div = null; st.revealed = false;
    if (st.i >= st.stages.length) return finish(true, st.bill.type === "amendment" ? "Presidential assent given. The Constitution stands amended." : "Presidential assent given. The Bill becomes an Act of Parliament.");
    render();
    scrollTop();
  }

  function jointStage() {
    return { k: "prompt", h: "JOINT", t: "Joint sitting", art: "Art. 108, 118(4)", scene: "After a deadlock, the President summons both Houses to sit together.",
      q: "Who presides over a joint sitting, and what majority decides?",
      o: ["The Speaker presides; a majority of members present and voting decides", "The Vice-President presides; two-thirds decides", "The Chief Justice presides; a simple majority decides", "The President presides; the Lok Sabha alone decides"], c: 0,
      why: "Article 118(4): the Speaker presides. Article 108(4): the Bill passes if a majority of the total members present and voting at the joint sitting agrees. Money Bills and Constitution Amendments are excluded." };
  }

  function finish(passed, note) {
    st.done = true; st.passed = passed; st.note = note;
    const score = st.right * 100 + (passed ? 300 : 0);
    st.score = score;
    if (passed) record.passed++;
    record.best = Math.max(record.best, score);
    save();
    render();
    scrollTop();
  }

  function renderResult() {
    const grade = st.passed ? (st.right >= st.rulings ? "Master of the House" : st.right * 2 >= st.rulings ? "Capable Presiding Officer" : "Lucky Legislator") : "Back to the Drawing Board";
    let h = `<div class="hs-card hs-result ${st.passed ? "ok" : "no"}">
      <div class="hs-stamp">${st.passed ? (st.bill.type === "amendment" ? "CONSTITUTION AMENDED" : "ACT OF PARLIAMENT") : "BILL LAPSED"}</div>
      <span class="hs-kick">${esc(TYPES[st.bill.type].label)}</span>
      <h3>${esc(st.bill.title)}</h3>
      <p class="hs-lede">${esc(st.note)}</p>
      <div class="hs-score"><b>${st.score}</b><span>points · ${st.right} of ${st.rulings} rulings correct</span><em>${grade}</em></div>
      <ol class="hs-log">`;
    st.log.forEach((l) => { h += `<li class="${l.ok ? "ok" : "no"}"><b>${l.ok ? "✓" : "✗"}</b> ${esc(l.t)} <i>${esc(l.note)}</i></li>`; });
    h += `</ol>
      <div class="hs-actions"><button class="btn btn-gold" data-act="again">Introduce another Bill</button>
        <button class="btn btn-ghost" data-tab="explore">See the full process</button></div></div>`;
    return h;
  }

  /* ---- Process explorer ---- */
  function renderExplore() {
    let h = `<div class="hs-card"><span class="hs-kick">Explore</span><h3>How a Bill becomes law</h3>
      <p class="hs-lede">Pick a kind of Bill and walk through every stage — who handles it, what the Constitution says, and what the Chair does.</p>
      <div class="hs-types">`;
    Object.keys(TYPES).forEach((k) => {
      h += `<button class="hs-type${exploreType === k ? " is-active" : ""}" data-etype="${k}"><b>${TYPES[k].label}</b><i>${TYPES[k].art}</i></button>`;
    });
    h += `</div><ol class="hs-steps">`;
    journey(exploreType, "LS").forEach((s, i) => {
      const who = s.h === "PRES" ? "President" : s.h === "STATES" ? "State Legislatures" : HOUSES[s.h].name;
      const what = s.k === "vote" ? (s.rule === "special" ? "Division: special majority" : "Division: simple majority") : s.k === "negotiate" ? "Floor management" : s.k === "event" ? "Order in the House" : "Ruling from the Chair";
      h += `<li class="hs-step"><span class="n">${i + 1}</span><div><b>${esc(s.t)}</b><small>${esc(who)} · ${esc(s.art || "")} · ${what}</small><p>${esc(s.ex || s.why || "")}</p></div></li>`;
    });
    h += `</ol></div>`;
    return h;
  }

  /* ---- Run the sitting (order of business) ---- */
  const AGENDA = [
    { t: "Oath, obituary references and welcome", n: "The sitting opens with oaths of new members and obituary references." },
    { t: "Question Hour", n: "Oral and written questions to Ministers — the first working hour." },
    { t: "Papers laid on the Table", n: "Ministers lay reports and documents before the House." },
    { t: "Zero Hour and matters under Rule 377", n: "Members raise urgent matters without prior notice." },
    { t: "Statements and Calling Attention", n: "Ministers make statements on matters of public importance." },
    { t: "Government legislative business", n: "Bills are taken up for discussion and passage." },
    { t: "Private Members' business and adjournment", n: "Private Members' Bills and resolutions close the day." }
  ];
  function renderSitting() {
    if (!sitting) {
      const idx = AGENDA.map((_, i) => i);
      for (let i = idx.length - 1; i > 0; i--) { const j = (i * 7 + 3) % (i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; }
      sitting = { order: idx, checked: false };
    }
    let h = `<div class="hs-card"><span class="hs-kick">Conduct the proceedings</span><h3>Set the Order of Business</h3>
      <p class="hs-lede">The House meets at 11 a.m. Put the day's business in the usual order using the arrows, then call the sitting to order.</p><ol class="hs-agenda">`;
    sitting.order.forEach((id, pos) => {
      const a = AGENDA[id];
      let cls = "hs-ag";
      if (sitting.checked) cls += id === pos ? " ok" : " no";
      h += `<li class="${cls}"><span class="n">${pos + 1}</span><div><b>${esc(a.t)}</b>${sitting.checked ? `<small>${esc(a.n)}${id === pos ? "" : " — belongs at position " + (id + 1)}</small>` : ""}</div>
        <span class="mv"><button data-mv="${pos}" data-dir="-1" aria-label="Move up"${pos === 0 || sitting.checked ? " disabled" : ""}>▲</button><button data-mv="${pos}" data-dir="1" aria-label="Move down"${pos === AGENDA.length - 1 || sitting.checked ? " disabled" : ""}>▼</button></span></li>`;
    });
    h += `</ol>`;
    if (!sitting.checked) h += `<div class="hs-actions"><button class="btn btn-gold" data-act="callorder">Call the House to order</button></div>`;
    else {
      const right = sitting.order.filter((id, pos) => id === pos).length;
      h += `<div class="hs-fb ${right === AGENDA.length ? "good" : "bad"}"><b>${right} of ${AGENDA.length} in the right place.</b> This is the typical order of business; the Business Advisory Committee and Chair may adjust it.</div>
        <div class="hs-actions"><button class="btn btn-gold" data-act="resit">Reshuffle and try again</button></div>`;
    }
    h += `</div>`;
    return h;
  }

  /* ---- events ---- */
  function onClick(e) {
    const el = e.target.closest("button");
    if (!el || el.disabled) return;
    const d = el.dataset;
    if (d.tab) { tab = d.tab; render(); return; }
    if (d.type) { draft.type = d.type; draft.titleIdx = 0; if (!TYPES[d.type].origin) draft.origin = "LS"; render(); return; }
    if (d.origin) { draft.origin = d.origin; render(); return; }
    if (d.title != null) { draft.titleIdx = +d.title; render(); return; }
    if (d.etype) { exploreType = d.etype; render(); return; }
    if (d.ans != null) { answer(+d.ans); return; }
    if (d.neg != null) { negotiate(+d.neg); return; }
    if (d.mv != null && sitting) {
      const p = +d.mv, q = p + (+d.dir);
      if (q >= 0 && q < sitting.order.length) { [sitting.order[p], sitting.order[q]] = [sitting.order[q], sitting.order[p]]; render(); }
      return;
    }
    switch (d.act) {
      case "start": startBill(); break;
      case "reveal": reveal(); break;
      case "next": next(); break;
      case "again": newBill(); break;
      case "callorder": sitting.checked = true; render(); break;
      case "resit": sitting = null; render(); break;
    }
  }

  return {
    init() {
      root = document.getElementById("houseApp");
      if (!root) return;
      root.addEventListener("click", onClick);
      render();
    },
    refreshLanguage() { /* content is English */ }
  };
})();
