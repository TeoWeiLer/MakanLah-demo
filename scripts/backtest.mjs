#!/usr/bin/env node
/**
 * MakanLah! — Automated Verification, Security & Durability Backtest Suite
 *
 * Zero external dependencies (uses Node.js built-in fetch).
 *
 * Usage:
 *   node scripts/backtest.mjs
 *   BASE_URL=http://127.0.0.1:3199 node scripts/backtest.mjs
 *   node scripts/backtest.mjs http://127.0.0.1:3199
 */

const BASE_URL = (
  process.argv[2] ||
  process.env.BASE_URL ||
  "http://127.0.0.1:3199"
).replace(/\/$/, "");

const TRUSTED_MAPS_HOSTS = new Set([
  "www.google.com",
  "google.com",
  "maps.google.com",
  "maps.app.goo.gl",
  "goo.gl",
]);

const SECRET_PATTERNS = [
  /AIza[0-9A-Za-z_-]{10,}/,
  /sb_secret_[0-9A-Za-z_-]+/i,
  /GEMINI_API_KEY/i,
  /SUPABASE_SERVICE_ROLE_KEY/i,
  /service_role/i,
];

function isAllowlistedMapsUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === "https:" &&
      TRUSTED_MAPS_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

async function rawFetch(path, { method = "POST", body, headers = {} } = {}) {
  const init = {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body:
      body !== undefined
        ? typeof body === "string"
          ? body
          : JSON.stringify(body)
        : undefined,
  };

  const res = await fetch(`${BASE_URL}${path}`, init);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, text, json };
}

function assert(cond, msg) {
  if (!cond) {
    throw new Error(msg);
  }
}

const results = [];

async function test(id, category, name, fn) {
  const started = Date.now();
  try {
    const detail = await fn();
    const ms = Date.now() - started;
    results.push({ id, category, name, status: "PASS", ms, detail: detail || "OK" });
    console.log(`[PASS] ${id} (${category}): ${name} — ${detail || "OK"} (${ms}ms)`);
  } catch (err) {
    const ms = Date.now() - started;
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ id, category, name, status: "FAIL", ms, detail: msg });
    console.log(`[FAIL] ${id} (${category}): ${name} — ${msg} (${ms}ms)`);
  }
}

async function run() {
  console.log(`\n=== MakanLah! Automated Backtest Suite ===`);
  console.log(`Target: ${BASE_URL}\n`);

  // 1. GET / — 200 HTML + security headers & no X-Powered-By
  await test("BT-01", "Security Headers", "GET / returns 200 HTML with hardened headers and no X-Powered-By", async () => {
    const res = await rawFetch("/", { method: "GET" });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    assert(ct.includes("text/html"), `Expected text/html content-type, got '${ct}'`);
    assert(res.text.includes("<!DOCTYPE html") || res.text.includes("<html"), "Response body does not look like HTML");

    const nosniff = res.headers.get("x-content-type-options");
    const xfo = res.headers.get("x-frame-options");
    const refPol = res.headers.get("referrer-policy");
    const permPol = res.headers.get("permissions-policy");
    const poweredBy = res.headers.get("x-powered-by");

    assert(nosniff === "nosniff", `Expected x-content-type-options=nosniff, got '${nosniff}'`);
    assert(xfo === "DENY", `Expected x-frame-options=DENY, got '${xfo}'`);
    assert(Boolean(refPol), `Missing referrer-policy header`);
    assert(Boolean(permPol), `Missing permissions-policy header`);
    assert(!poweredBy, `x-powered-by header must be absent, got '${poweredBy}'`);

    return `nosniff=${nosniff}, xfo=${xfo}, referrer=${refPol}, permissions=${permPol}`;
  });

  // 2. GET /api/health — 200 { ok: true } with zero secrets leaked
  await test("BT-02", "Health & Secrets", "GET /api/health returns 200 { ok: true } with zero secret leaks", async () => {
    const res = await rawFetch("/api/health", { method: "GET" });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(res.json?.ok === true, `Expected { ok: true }, got ${res.text}`);
    for (const pattern of SECRET_PATTERNS) {
      assert(!pattern.test(res.text), `Secret pattern ${pattern} matched in /api/health response!`);
    }
    return `ok=true, mode=${res.json.mode}, hasGemini=${res.json.hasGeminiKey}, hasSupabase=${res.json.hasSupabase}`;
  });

  // 3. GET /api/config — 200, cache-control: no-store, never exposes server secrets
  await test("BT-03", "Secret Hygiene", "GET /api/config returns 200 with Cache-Control: no-store and no server secrets", async () => {
    const res = await rawFetch("/api/config", { method: "GET" });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    const cc = (res.headers.get("cache-control") || "").toLowerCase();
    assert(cc.includes("no-store"), `Expected Cache-Control containing 'no-store', got '${cc}'`);

    assert(res.json && typeof res.json === "object", "Response is not a JSON object");
    const allowedKeys = new Set(["googleMapsApiKey", "supabaseUrl", "supabaseAnonKey"]);
    const keys = Object.keys(res.json);
    const unexpectedKeys = keys.filter((k) => !allowedKeys.has(k));
    assert(unexpectedKeys.length === 0, `Unexpected keys exposed by /api/config: ${unexpectedKeys.join(", ")}`);

    assert(
      !/GEMINI_API_KEY|SUPABASE_SERVICE_ROLE_KEY|sb_secret|service_role/i.test(res.text),
      "Server-only secret leaked in /api/config!"
    );

    return `keys=[${keys.join(",")}], cache-control=${cc}`;
  });

  // 4. POST /api/midpoint — fair MRT midpoint for ["Jurong East", "Tampines"]
  await test("BT-04", "MRT Midpoint", "POST /api/midpoint computes fair SG MRT midpoint for Jurong East + Tampines", async () => {
    const res = await rawFetch("/api/midpoint", {
      body: { stations: ["Jurong East", "Tampines"] },
    });
    assert(res.status === 200, `Expected 200, got ${res.status}: ${res.text}`);
    const station = res.json?.midpointStation || res.json?.stationName;
    assert(typeof station === "string" && station.length > 0, `Missing midpoint station: ${res.text}`);
    assert(
      Array.isArray(res.json?.matchedOrigins) && res.json.matchedOrigins.length >= 2,
      `Expected >=2 matchedOrigins, got ${JSON.stringify(res.json?.matchedOrigins)}`
    );
    assert(
      typeof res.json?.lat === "number" &&
        res.json.lat > 1.15 &&
        res.json.lat < 1.5 &&
        typeof res.json?.lng === "number" &&
        res.json.lng > 103.6 &&
        res.json.lng < 104.1,
      `Midpoint coordinates out of Singapore bounds: (${res.json?.lat}, ${res.json?.lng})`
    );
    return `${res.json.matchedOrigins.join(" + ")} -> ${station} (avg ${res.json.averageDistanceKm}km)`;
  });

  // 5. POST /api/midpoint — rejects >64KB payload (413) & malformed JSON (400)
  await test("BT-05", "Midpoint Security", "POST /api/midpoint rejects >64KB payload (413) and malformed JSON (400)", async () => {
    const badJson = await rawFetch("/api/midpoint", { body: "{malformed-json" });
    assert(badJson.status === 400, `Expected 400 for malformed JSON, got ${badJson.status}`);

    const badType = await rawFetch("/api/midpoint", { body: { stations: "Jurong East" } });
    assert(badType.status === 400, `Expected 400 for non-array stations, got ${badType.status}`);

    const oversized = await rawFetch("/api/midpoint", {
      body: { stations: ["X".repeat(70_000)] },
    });
    assert(oversized.status === 413, `Expected 413 for >64KB payload, got ${oversized.status}`);

    return `malformedJson=400, badType=400, >64KB=413`;
  });

  // 6. POST /api/voice-note — accepts valid demoTranscript
  await test("BT-06", "Voice Note", "POST /api/voice-note accepts valid demoTranscript and extracts constraints", async () => {
    const res = await rawFetch("/api/voice-note", {
      body: {
        demoTranscript: "Eh guys must be MUIS halal ah, craving spicy near Bugis under $25 with veg options!",
        senderName: "Marcus",
      },
    });
    assert(res.status === 200, `Expected 200, got ${res.status}: ${res.text}`);
    assert(typeof res.json?.transcript === "string" && res.json.transcript.length > 0, "Missing transcript");
    assert(res.json?.detectedHalal === true, `Expected detectedHalal=true, got ${res.json?.detectedHalal}`);
    assert(res.json?.detectedVeg === true, `Expected detectedVeg=true, got ${res.json?.detectedVeg}`);
    assert(res.json?.detectedBudgetSgd === 25, `Expected detectedBudgetSgd=25, got ${res.json?.detectedBudgetSgd}`);
    assert(
      typeof res.json?.detectedLocation === "string" && res.json.detectedLocation.toLowerCase().includes("bugis"),
      `Expected Bugis location, got ${res.json?.detectedLocation}`
    );
    return `halal=true, veg=true, budget=$25, loc=${res.json.detectedLocation}, mode=${res.json.mode}`;
  });

  // 7. POST /api/voice-note — rejects bad MIME (400), malformed JSON/empty (400), and >2MB body (413)
  await test("BT-07", "Voice Security", "POST /api/voice-note rejects bad MIME (400) and >2MB body (413)", async () => {
    const sampleB64 = Buffer.from("fake-audio-frame-test-123456").toString("base64");

    for (const badMime of ["text/html", "application/octet-stream", "image/svg+xml"]) {
      const rMime = await rawFetch("/api/voice-note", {
        body: { audioBase64: sampleB64, mimeType: badMime, senderName: "Verifier" },
      });
      assert(rMime.status === 400, `Expected 400 for bad MIME '${badMime}', got ${rMime.status}`);
    }

    const rBadJson = await rawFetch("/api/voice-note", { body: "{broken-json" });
    assert(rBadJson.status === 400, `Expected 400 for malformed JSON, got ${rBadJson.status}`);

    const rEmpty = await rawFetch("/api/voice-note", { body: {} });
    assert(rEmpty.status === 400, `Expected 400 for empty payload, got ${rEmpty.status}`);

    const over2Mb = "A".repeat(2_200_000);
    const rHuge = await rawFetch("/api/voice-note", {
      body: { audioBase64: over2Mb, mimeType: "audio/webm" },
    });
    assert(rHuge.status === 413, `Expected 413 for >2MB body, got ${rHuge.status}`);

    return `badMime(x3)=400, badJson=400, empty=400, >2MB=413`;
  });

  // 8. POST /api/decide — honors require_muis_halal: true (never selects injected non-halal venue)
  await test("BT-08", "Halal Lock", "POST /api/decide honors require_muis_halal: true and rejects injected non-halal venue", async () => {
    const injectedNonHalal = {
      id: "injected-pork-ramen",
      name: "Tonkotsu Pork Ramen Bar",
      badge_type: "maps_grounded",
      badge_label: "Non-Halal",
      address: "1 Tras Link, Singapore",
      lat: 1.276,
      lng: 103.844,
      cuisine: "Japanese Pork Ramen",
      price_signal: "$18–$24 / pax",
      opening_hours: "Open daily",
      vibe_tags: ["Ramen"],
      why_it_works: "Rich pork bone broth",
      maps_url: "http://evil-redirect.example/phish",
      is_muis_halal: false,
    };

    // Case A: ONLY the injected non-halal venue is provided with a 'love' vote
    const resOnlyNonHalal = await rawFetch("/api/decide", {
      body: {
        options: [injectedNonHalal],
        votes: [{ option_id: "injected-pork-ramen", user_id: "u1", vote: "love" }],
        constraints: { require_muis_halal: true, hard_constraints: ["MUIS_HALAL"] },
        trigger: "tie_breaker",
      },
    });
    assert(resOnlyNonHalal.status === 200, `Expected 200, got ${resOnlyNonHalal.status}: ${resOnlyNonHalal.text}`);
    assert(
      resOnlyNonHalal.json?.winningOptionId !== "injected-pork-ramen",
      `CRITICAL: /api/decide picked injected non-halal venue '${resOnlyNonHalal.json?.winner?.name}'!`
    );
    assert(
      resOnlyNonHalal.json?.winner?.badge_type === "muis_verified" ||
        resOnlyNonHalal.json?.winner?.badge_type === "mixed_hawker",
      `Expected MUIS-safe fallback winner, got badge_type=${resOnlyNonHalal.json?.winner?.badge_type}`
    );
    assert(
      isAllowlistedMapsUrl(resOnlyNonHalal.json?.winner?.maps_url),
      `Winner maps_url not allowlisted https Google Maps URL: ${resOnlyNonHalal.json?.winner?.maps_url}`
    );

    // Case B: Mixed list with heavily-voted non-halal venue vs MUIS-verified venue with untrusted URL
    const safeHalalOption = {
      id: "safe-muis-spot",
      name: "Hajah Maimunah Restaurant",
      badge_type: "muis_verified",
      badge_label: "Halal · MUIS Certified",
      address: "11 Jalan Pisang, Singapore 199078",
      lat: 1.3022,
      lng: 103.8577,
      cuisine: "Malay Nasi Padang",
      price_signal: "$12–$18 / pax",
      opening_hours: "Open daily",
      vibe_tags: ["Air-Con", "Halal"],
      why_it_works: "MUIS halal heritage nasi padang near Bugis.",
      maps_url: "http://untrusted-site.example/maps",
      is_muis_halal: true,
    };

    const resMixed = await rawFetch("/api/decide", {
      body: {
        options: [injectedNonHalal, safeHalalOption],
        votes: [
          { option_id: "injected-pork-ramen", user_id: "u1", vote: "love" },
          { option_id: "injected-pork-ramen", user_id: "u2", vote: "love" },
          { option_id: "safe-muis-spot", user_id: "u3", vote: "yes" },
        ],
        constraints: { require_muis_halal: true },
        trigger: "consensus",
      },
    });
    assert(resMixed.status === 200, `Expected 200 for mixed decide, got ${resMixed.status}`);
    assert(
      resMixed.json?.winningOptionId === "safe-muis-spot",
      `Expected safe-muis-spot to win over non-halal, got ${resMixed.json?.winningOptionId}`
    );
    assert(
      isAllowlistedMapsUrl(resMixed.json?.winner?.maps_url),
      `Unsafe maps_url echoed back in /api/decide: ${resMixed.json?.winner?.maps_url}`
    );

    return `onlyNonHalal->fallback '${resOnlyNonHalal.json.winner.name}', mixed->'${resMixed.json.winner.name}', maps_url sanitized`;
  });

  // 9. POST /api/decide — rejects >64KB (413) & malformed JSON (400)
  await test("BT-09", "Decide Security", "POST /api/decide rejects >64KB payload (413) and malformed JSON (400)", async () => {
    const rBadJson = await rawFetch("/api/decide", { body: "{not-json" });
    assert(rBadJson.status === 400, `Expected 400 for malformed JSON, got ${rBadJson.status}`);

    const rHuge = await rawFetch("/api/decide", {
      body: {
        trigger: "tie_breaker",
        options: [{ id: "big", name: "X".repeat(70_000) }],
      },
    });
    assert(rHuge.status === 413, `Expected 413 for >64KB payload, got ${rHuge.status}`);

    return `malformedJson=400, >64KB=413`;
  });

  // 10. GET /api/room — returns 200 with room/profiles/constraints and no secret leaks
  await test("BT-10", "Room Bootstrap", "GET /api/room returns 200 with room, profiles, and active constraints", async () => {
    const res = await rawFetch("/api/room", { method: "GET" });
    assert(res.status === 200, `Expected 200, got ${res.status}: ${res.text}`);
    assert(res.json?.room && typeof res.json.room.id === "string", "Missing room object");
    assert(
      res.json?.room?.active_constraints &&
        Array.isArray(res.json.room.active_constraints.hard_constraints),
      "Missing room.active_constraints.hard_constraints"
    );
    assert(
      Array.isArray(res.json?.profiles) && res.json.profiles.length >= 1,
      `Expected non-empty profiles array, got ${JSON.stringify(res.json?.profiles)}`
    );
    for (const pattern of SECRET_PATTERNS) {
      assert(!pattern.test(res.text), `Secret pattern ${pattern} matched in /api/room response!`);
    }
    return `mode=${res.json.mode}, profiles=${res.json.profiles.length}, hardConstraints=[${res.json.room.active_constraints.hard_constraints.join(",")}]`;
  });

  // 11. POST /api/recommend — valid options, sanitized allowlisted https Google Maps URLs, honors excludeIds/excludeNames
  await test("BT-11", "Recommend & Veto", "POST /api/recommend returns allowlisted https Google Maps URLs and honors excludeIds/excludeNames", async () => {
    // Use an isolated non-UUID roomId so Supabase read-only queries work without mutating the live demo room
    const ephemeralRoomId = "backtest-room-readonly";

    // Part A: Initial recommendation (fallback pool for deterministic exclude check)
    const first = await rawFetch("/api/recommend", {
      body: {
        roomId: ephemeralRoomId,
        useFallback: true,
        midpointStation: "Bugis",
      },
    });
    assert(first.status === 200, `Expected 200 on initial recommend, got ${first.status}: ${first.text}`);
    const firstOptions = first.json?.poll?.options;
    assert(Array.isArray(firstOptions) && firstOptions.length > 0, "Initial recommend returned 0 options");
    for (const opt of firstOptions) {
      assert(
        isAllowlistedMapsUrl(opt.maps_url),
        `Option '${opt.name}' has non-allowlisted maps_url: ${opt.maps_url}`
      );
    }

    // Part B: Exclude ALL first-round option IDs & names -> must return fresh non-excluded options
    const excludedIds = firstOptions.map((o) => o.id);
    const excludedNames = firstOptions.map((o) => o.name);
    const second = await rawFetch("/api/recommend", {
      body: {
        roomId: ephemeralRoomId,
        useFallback: true,
        excludeIds: excludedIds,
        excludeNames: excludedNames,
      },
    });
    assert(second.status === 200, `Expected 200 on reroll recommend, got ${second.status}: ${second.text}`);
    const secondOptions = second.json?.poll?.options;
    assert(Array.isArray(secondOptions) && secondOptions.length > 0, "Reroll recommend returned 0 options");

    const excludedIdSet = new Set(excludedIds.map((id) => id.toLowerCase()));
    const excludedNameSet = new Set(excludedNames.map((n) => n.toLowerCase()));
    for (const opt of secondOptions) {
      assert(
        !excludedIdSet.has(opt.id.toLowerCase()),
        `Excluded option ID '${opt.id}' was returned despite excludeIds!`
      );
      assert(
        !excludedNameSet.has(opt.name.toLowerCase()),
        `Excluded option name '${opt.name}' was returned despite excludeNames!`
      );
      assert(
        isAllowlistedMapsUrl(opt.maps_url),
        `Reroll option '${opt.name}' has non-allowlisted maps_url: ${opt.maps_url}`
      );
    }

    // Part C: Untrusted maps_url in customOptions must be sanitized to allowlisted https Google Maps URL
    const sanitizedRes = await rawFetch("/api/recommend", {
      body: {
        roomId: ephemeralRoomId,
        customOptions: [
          {
            ...firstOptions[0],
            id: "opt-unsafe-url-test",
            maps_url: "javascript:alert(1)",
          },
          {
            ...firstOptions[0],
            id: "opt-http-url-test",
            maps_url: "http://phishing.example/maps",
          },
        ],
      },
    });
    assert(sanitizedRes.status === 200, `Expected 200 for customOptions sanitize check, got ${sanitizedRes.status}`);
    for (const opt of sanitizedRes.json?.poll?.options || []) {
      assert(
        isAllowlistedMapsUrl(opt.maps_url),
        `Untrusted maps_url was NOT sanitized: ${opt.maps_url}`
      );
    }

    return `initial=${firstOptions.length}, reroll=${secondOptions.length} (0 excluded leaked), unsafe URLs sanitized`;
  });

  // 12. POST /api/recommend (live pipeline) — verify live Supabase/Gemini/curated recommendation + excludeIds/excludeNames
  await test("BT-12", "Recommend Live", "POST /api/recommend live pipeline returns valid options with allowlisted Maps URLs", async () => {
    const ephemeralRoomId = "backtest-room-readonly";
    const res = await rawFetch("/api/recommend", {
      body: {
        roomId: ephemeralRoomId,
        constraints: {
          hard_constraints: ["MUIS_HALAL"],
          location_anchor: "Bugis",
          budget_max_sgd: 25,
          vetoed_cuisines: [],
          desired_vibes: ["Air-Con"],
          passive_loop_detected: false,
        },
      },
    });
    assert(res.status === 200, `Expected 200 on live recommend, got ${res.status}: ${res.text}`);
    const opts = res.json?.poll?.options;
    assert(Array.isArray(opts) && opts.length > 0, "Live recommend returned 0 options");
    for (const opt of opts) {
      assert(
        isAllowlistedMapsUrl(opt.maps_url),
        `Live option '${opt.name}' has non-allowlisted maps_url: ${opt.maps_url}`
      );
    }

    // Verify excluding the top live pick excludes it on the next call
    const topPick = opts[0];
    const resExclude = await rawFetch("/api/recommend", {
      body: {
        roomId: ephemeralRoomId,
        excludeIds: [topPick.id],
        excludeNames: [topPick.name],
        constraints: {
          hard_constraints: ["MUIS_HALAL"],
          location_anchor: "Bugis",
          budget_max_sgd: 25,
          vetoed_cuisines: [],
          desired_vibes: ["Air-Con"],
          passive_loop_detected: false,
        },
      },
    });
    assert(resExclude.status === 200, `Expected 200 on live exclude recommend, got ${resExclude.status}`);
    const opts2 = resExclude.json?.poll?.options || [];
    assert(opts2.length > 0, "Live exclude recommend returned 0 options");
    const leaked = opts2.filter(
      (o) =>
        o.id.toLowerCase() === topPick.id.toLowerCase() ||
        o.name.toLowerCase() === topPick.name.toLowerCase()
    );
    assert(
      leaked.length === 0,
      `Excluded live pick '${topPick.name}' (${topPick.id}) leaked back in live recommend!`
    );
    for (const opt of opts2) {
      assert(
        isAllowlistedMapsUrl(opt.maps_url),
        `Live exclude option '${opt.name}' has non-allowlisted maps_url: ${opt.maps_url}`
      );
    }

    return `live=${opts.length} picks, excluded '${topPick.name}' -> ${opts2.length} fresh picks, all Maps URLs valid`;
  });

  const passed = results.filter((r) => r.status === "PASS").length;
  const failed = results.filter((r) => r.status === "FAIL").length;
  console.log(`\n=== Summary: ${passed}/${results.length} PASSED, ${failed} FAILED ===\n`);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

run().catch((err) => {
  console.error("Backtest runner crashed:", err);
  process.exit(1);
});
