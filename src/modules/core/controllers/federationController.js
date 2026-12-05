import axios from "axios";

// ---------------------------------------------------------------------------
// Federation controller (CORE / GBSKS backend only, in practice).
//
// Pulls LIVE stats + targeted notices from the OTHER three standalone backends
// (GFMSC School, PHCTP Training, PHCP Medical) over their internal REST API
// (/api/internal/*), authenticated with the shared X-Internal-Secret header.
//
// Deployed URLs come from env so the same source works locally (localhost:5002
// / 5003 / 5004) and in production (each app's own Vercel URL):
//   SCHOOL_BACKEND_URL, TRAINING_BACKEND_URL, MEDICAL_BACKEND_URL
// ---------------------------------------------------------------------------

const REMOTES = () =>
  [
    { key: "school", label: "GFMSC School", url: process.env.SCHOOL_BACKEND_URL },
    { key: "training", label: "PHCTP Training", url: process.env.TRAINING_BACKEND_URL },
    { key: "medical", label: "PHCP Medical", url: process.env.MEDICAL_BACKEND_URL },
  ].filter((r) => r.url);

const call = async (remote, path) => {
  const base = String(remote.url).replace(/\/+$/, "");
  const { data } = await axios.get(`${base}${path}`, {
    headers: { "X-Internal-Secret": process.env.INTERNAL_API_SECRET || "" },
    timeout: 8000,
  });
  return data;
};

const collect = async (path) =>
  Promise.all(
    REMOTES().map(async (r) => {
      try {
        return { key: r.key, label: r.label, online: true, data: await call(r, path) };
      } catch (err) {
        return { key: r.key, label: r.label, online: false, error: err?.message || "unreachable" };
      }
    }),
  );

const EMPTY = { admins: 0, students: 0, teachers: 0, trainees: 0, patients: 0, branches: 0, notices: 0, revenue: 0 };

export const stats = async (_req, res) => {
  const remotes = await collect("/api/internal/stats");
  const totals = remotes.reduce((acc, r) => {
    if (!r.online) return acc;
    const s = r.data?.stats || {};
    for (const k of Object.keys(EMPTY)) acc[k] += Number(s[k]) || 0;
    return acc;
  }, { ...EMPTY });

  return res.status(200).json({ success: true, remotes, totals, generatedAt: new Date().toISOString() });
};

export const notices = async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 5, 20);
  const remotes = await collect(`/api/internal/notices?limit=${limit}`);
  const items = remotes.flatMap((r) =>
    r.online ? (r.data?.items || []).map((n) => ({ ...n, source: r.key, sourceLabel: r.label })) : [],
  );
  items.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  return res.status(200).json({ success: true, items: items.slice(0, limit * 3) });
};
