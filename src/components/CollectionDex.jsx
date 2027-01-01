/* 📖 コレクション図鑑(2026-11 コレクション図鑑 → 2026-12末・オーナー要望で、かざり・演出・とくべつ も図鑑に)
   出会ったもの・引いたものは姿と名前、まだのものはシルエットと「？？？」。集計は lib/collection.js。
   押すと、そのマスのすぐ下の段にくわしい内容が開く(上に出すと、下のほうを押したときに見えない)。
   方針(CLAUDE.md): 遊びの指標で、銘柄の良し悪しとは無関係。集めるために銘柄を増やすことは勧めない */
import { Fragment, useState } from "react";
import { Overlay, gridImage, Creature } from "./ui.jsx";
import { EvoCeremony, atStage } from "./fx.jsx";
import { TYPES, STAGES } from "../data/constants.js";
import { SPECIES_POOL } from "../data/species.js";
import { buildSpeciesPixels } from "../lib/sprites.js";
import { SPECIES_TOTAL, UR_FX } from "../lib/stock.js";
import { collectionOf, FX_KEYS, UR_NAMES } from "../lib/collection.js";
import { getSpecials } from "../lib/specials.js";
import { evoPoolFor, EVO_KINDS, EVO_KIND_KEYS, EVO_FX } from "../data/evolution.js";
import { ymd } from "../lib/util.js";

const mono = "'DotGothic16', ui-monospace, monospace";
const MODEL = { type: "play", index: 3 }; // かざりの見本を着る子(パンダ)
const FX_GROUPS = [["ultra", "超レア", "#ffd166"], ["rare", "レア", "#7dd3fc"], ["normal", "通常", "#c7cdec"]];
const note = { fontSize: 10.5, color: "#8b93b8", lineHeight: 1.7 };
const dark = (hidden) => ({ filter: hidden ? "brightness(0) invert(.22)" : "none", opacity: hidden ? 0.75 : 1 });

function SpeciesImg({ type, index, size, opts, hidden }) {
  const { grid, w, h } = buildSpeciesPixels(type, index, opts);
  const dw = h / w > 1.1 ? Math.round(size * 1.1 * (w / h)) : size;
  return <img src={gridImage(grid)} alt="" width={dw} height={Math.round(dw * (h / w))} style={{ imageRendering: "pixelated", display: "block", ...dark(hidden) }} />;
}

/* 3列のマス。items: [{key, got, color, face, name, sub}]。開いたマスの段のすぐ下に detail をはさむ */
function Tiles({ items, pick, onPick, detail }) {
  const at = items.findIndex((x) => x.key === pick), after = at < 0 ? -1 : Math.min(items.length - 1, Math.floor(at / 3) * 3 + 2);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>
      {items.map((x, i) => (
        <Fragment key={x.key}>
          <button data-tile={x.key} data-got={x.got ? "1" : "0"} disabled={!x.got} aria-expanded={pick === x.key} onClick={() => onPick(pick === x.key ? null : x.key)} style={{
            appearance: "none", font: "inherit", cursor: x.got ? "pointer" : "default", boxSizing: "border-box", borderRadius: 10, padding: "8px 4px 6px", minWidth: 0,
            display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", gap: 4, minHeight: 86,
            background: x.got ? x.bg || "#171c38" : "#10142a", border: `1.5px solid ${pick === x.key ? x.color : x.got ? `${x.color}55` : "#1f2540"}`,
          }}>
            {x.face}
            <span style={{ fontSize: 10.5, color: x.got ? "#f2f4ff" : "#4a5170", fontWeight: x.got ? 700 : 400, textAlign: "center", lineHeight: 1.3, overflowWrap: "anywhere" }}>{x.got ? x.name : "？？？"}</span>
          </button>
          {i === after && <div data-tile-detail style={{ gridColumn: "1 / -1", border: `1.5px solid ${items[at].color}88`, borderRadius: 14, padding: 12, background: "#141830", minWidth: 0 }}>{detail}</div>}
        </Fragment>
      ))}
    </div>
  );
}
// 絵文字は影にすると四角や丸のかたまりになって分からないので、まだのものは「？」
const Icon = ({ on, children }) => <span style={{ fontSize: on ? 30 : 24, lineHeight: "42px", color: "#3f4666", fontFamily: on ? undefined : mono }}>{on ? children : "？"}</span>;
const Head = ({ color, label, n, total }) => (
  <div style={{ fontSize: 12, fontWeight: 700, color, margin: "14px 0 6px" }}>{label} <span style={{ color: "#8b93b8", fontWeight: 400 }}>{total ? `${n}/${total}` : `${n}匹`}</span></div>
);

export function CollectionDexModal({ stocks, onSelect, onClose }) {
  const c = collectionOf(stocks);
  const [tab, setTab] = useState("species");
  const [pick, setPick] = useState(null);
  const [scene, setScene] = useState(null); // 演出の再生
  const packs = getSpecials();
  const go = (id) => { onClose(); onSelect(id); };

  const Owners = ({ label, list }) => (
    <div style={{ fontSize: 12, color: "#c7cdec", marginTop: 8, lineHeight: 1.9 }}>
      {label}：
      {list.map((s) => (
        <button key={s.id} onClick={() => go(s.id)} style={{ all: "unset", cursor: "pointer", color: "#ffd166", marginRight: 10 }}>{s.name}{s.status === "sold" ? "（卒業）" : ""} ›</button>
      ))}
    </div>
  );
  const Title = ({ children, sub, color }) => <div style={{ fontSize: 15, color: "#f2f4ff", fontWeight: 700 }}>{children}<span style={{ fontSize: 12, color, marginLeft: 8 }}>{sub}</span></div>;
  const Grow = ({ type, index, kind }) => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0,1fr))", gap: 6, alignItems: "end", marginTop: 10 }}>
      {STAGES.filter((x) => (kind ? x.no >= 2 : x.no <= 4)).map((x) => (
        <div key={x.no} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}>
          <SpeciesImg type={type} index={index} size={x.no === 1 ? 46 : 52} opts={{ stageNo: x.no, evoKind: kind || evoPoolFor(type)[0] }} />
          <span style={{ fontSize: 10.5, color: "#8b93b8" }}>{x.name}</span>
        </div>
      ))}
    </div>
  );

  const tiles = (items, detail) => <Tiles items={items} pick={pick} onPick={setPick} detail={pick && items.some((x) => x.key === pick) ? detail() : null} />;
  const spOf = () => { const [type, i] = pick.split(":"); return { type, index: Number(i) }; };

  const body = {
    species: () => Object.keys(SPECIES_POOL).map((type) => {
      const t = TYPES[type], pool = SPECIES_POOL[type], key = (i) => `${type}:${i}`;
      return (
        <div key={type}>
          <Head color={t.color} label={`${t.icon} ${t.label}`} n={pool.filter((_, i) => c.species.has(key(i))).length} total={pool.length} />
          {tiles(pool.map((sp, i) => ({ key: key(i), got: c.species.has(key(i)), color: t.color, bg: t.dark, name: sp.name, face: <SpeciesImg type={type} index={i} size={46} hidden={!c.species.has(key(i))} /> })), () => (<>
            <Title sub={`${t.icon} ${t.label}`} color={t.color}>{pool[spOf().index].name}</Title>
            <Grow {...spOf()} />
            <div style={{ ...note, marginTop: 4 }}>育つすがたの見本です（かざりは銘柄ごとに違います）</div>
            <Owners label="この種族の銘柄" list={c.species.get(pick)} />
          </>))}
        </div>
      );
    }),
    kinds: () => (<>
      <Head color="#5eead4" label="🎀 進化のかざり" n={c.kinds.size} total={EVO_KIND_KEYS.length} />
      {tiles(EVO_KIND_KEYS.map((k) => ({ key: k, got: c.kinds.has(k), color: "#5eead4", name: EVO_KINDS[k].name, face: <SpeciesImg {...MODEL} size={50} opts={{ stageNo: 3, evoKind: k }} hidden={!c.kinds.has(k)} /> })), () => (<>
        <Title>{EVO_KINDS[pick].name}</Title>
        <Grow {...MODEL} kind={pick} />
        <div style={{ ...note, marginTop: 4 }}>見本のパンダが着ています。研究ステージが上がると、かざりも育ちます</div>
        <Owners label="この かざり の銘柄" list={c.kinds.get(pick)} />
      </>))}
    </>),
    fx: () => FX_GROUPS.map(([tier, label, color]) => {
      const keys = FX_KEYS.filter((k) => EVO_FX[k].tier === tier);
      return (
        <div key={tier}>
          <Head color={color} label={label} n={keys.filter((k) => c.fx.has(k)).length} total={keys.length} />
          {tiles(keys.map((k) => ({ key: k, got: c.fx.has(k), color, name: EVO_FX[k].name, face: <Icon on={c.fx.has(k)}>{EVO_FX[k].icon}</Icon> })), () => {
            const list = c.fx.get(pick), f = EVO_FX[pick], one = list[0];
            const play = () => setScene({ stock: one.star || one.reborn ? one.stock : atStage(one.stock, one.stage), stage: STAGES[one.stage - 1] || STAGES[1], tier, kind: pick, star: one.star, reborn: !!one.reborn, replay: true });
            return (<>
              <Title sub={label} color={color}>{f.icon} {f.name}</Title>
              {f.trace && (
                <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 8 }}>
                  <div style={{ width: 118, flexShrink: 0, display: "flex", justifyContent: "center", padding: "26px 0 10px", borderRadius: 10, background: "#0b0e1f", overflow: "hidden" }}><Creature live stock={{ ...one.stock, evoFx: pick }} size={66} /></div>
                  <div style={{ ...note, minWidth: 0 }}><b style={{ color: "#c7cdec" }}>なごり</b><br />{f.trace}</div>
                </div>
              )}
              <button data-play onClick={play} style={{ appearance: "none", font: "inherit", cursor: "pointer", marginTop: 10, padding: "8px 14px", borderRadius: 999, border: `1px solid ${color}88`, background: `${color}1f`, color, fontSize: 12, fontWeight: 700 }}>▶ 進化の場面を見る</button>
              <Owners label="この演出を引いた銘柄" list={list.map((x) => x.stock)} />
            </>);
          })}
        </div>
      );
    }),
    special: () => (<>
      <Head color="#ffd166" label="👑 デンセツの輝き" n={c.ur.size} total={UR_FX.length} />
      {tiles(UR_FX.map((k) => ({ key: k, got: c.ur.has(k), color: "#ffd166", name: UR_NAMES[k][0], face: <Icon on={c.ur.has(k)}>{UR_NAMES[k][1]}</Icon> })), () => (<>
        <Title>{UR_NAMES[pick][1]} {UR_NAMES[pick][0]}</Title>
        <div style={{ position: "relative", isolation: "isolate", height: 96, marginTop: 8, borderRadius: 10, overflow: "hidden", background: "#0b0e1f", display: "flex", alignItems: "flex-end", justifyContent: "center", paddingBottom: 6, boxSizing: "border-box" }}>
          <div className={`kzUr kzUr-${pick}`} style={{ position: "absolute", inset: 0, borderRadius: 10, opacity: 0.8 }} />
          <Creature stock={c.ur.get(pick)[0]} size={62} />
        </div>
        <div style={{ ...note, marginTop: 4 }}>デンセツ（Lv.26〜）のカードに付く光です。どれになるかは銘柄ごとに決まっています</div>
        <Owners label="この輝きの銘柄" list={c.ur.get(pick)} />
      </>))}
      <Head color="#f0abfc" label="✨ いろちがい" n={c.shiny.length} />
      {c.shiny.length ? tiles(c.shiny.map((s) => ({ key: `s${s.id}`, got: true, color: "#f0abfc", name: s.name, face: <Creature stock={s} size={48} shadow={false} /> })), () => {
        const s = c.shiny.find((x) => `s${x.id}` === pick);
        return (<><Title>{s.name}</Title><div style={{ ...note, marginTop: 4 }}>{s.shinyAt ? `${ymd(s.shinyAt)} に当選` : "いろちがい"}（調査・メモを保存したときの抽選）</div><Owners label="くわしく" list={[s]} /></>);
      }) : <div style={note}>まだいません。調査・メモを保存したときに、まれに変わります</div>}
      {packs.length > 0 && (<>
        <Head color="#fcd34d" label="🌟 とくべつキャラ" n={packs.filter((p) => c.special.has(p.key)).length} total={packs.length} />
        {tiles(packs.map((p) => ({ key: `p${p.key}`, got: c.special.has(p.key), color: "#fcd34d", name: "とくべつ", face: <div style={dark(!c.special.has(p.key))}><Creature stock={{ code: "0", type: "metal", special: p.key, logs: [] }} size={48} shadow={false} /></div> })), () => <Owners label="出会った銘柄" list={c.special.get(pick.slice(1))} />)}
      </>)}
    </>),
  };
  const TABS = [["species", "種族", c.species.size, SPECIES_TOTAL], ["kinds", "かざり", c.kinds.size, EVO_KIND_KEYS.length], ["fx", "演出", c.fx.size, FX_KEYS.length], ["special", "とくべつ", c.ur.size + c.shiny.length + packs.filter((p) => c.special.has(p.key)).length, 0]];

  return (<>
    <Overlay onClose={onClose} z={60}>
      <div data-collection style={{ background: "#0e1122", border: "2px solid #3b4470", borderRadius: 18, padding: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: 15, color: "#ffd166", fontWeight: 700 }}>📖 コレクション図鑑 <span style={{ fontSize: 12, color: "#8b93b8" }}>{c.got}/{c.total}</span></div>
          <button aria-label="図鑑を閉じる" onClick={onClose} className="kzHit" style={{ all: "unset", cursor: "pointer", color: "#8b93b8", fontSize: 18, padding: "4px 8px" }}>✕</button>
        </div>
        <div style={{ height: 8, borderRadius: 4, background: "#1b2140", overflow: "hidden", margin: "10px 0" }}>
          <div style={{ width: `${(c.got / c.total) * 100}%`, height: "100%", background: "linear-gradient(90deg,#ffd16688,#ffd166)" }} />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0,1fr))", gap: 5 }}>
          {TABS.map(([k, label, n, total]) => (
            <button key={k} data-ctab={k} aria-pressed={tab === k} onClick={() => { setTab(k); setPick(null); }} style={{ appearance: "none", font: "inherit", cursor: "pointer", minWidth: 0, padding: "7px 2px", borderRadius: 10, border: `1.5px solid ${tab === k ? "#ffd166" : "#252b48"}`, background: tab === k ? "#ffd1661f" : "#12152a", color: tab === k ? "#ffd166" : "#8b93b8", fontSize: 12, fontWeight: 700, lineHeight: 1.4 }}>
              {label}<br /><span style={{ fontSize: 10.5, fontWeight: 400 }}>{total ? `${n}/${total}` : n}</span>
            </button>
          ))}
        </div>
        {body[tab]()}
        <div style={{ fontSize: 10.5, color: "#8088ad", marginTop: 14, lineHeight: 1.7 }}>
          登録した銘柄（卒業生も含む）が出会ったもの・引いたものがここに残ります。図鑑から削除した銘柄のぶんは数えません。
          集めた数は研究の足あとを表す遊びの指標で、銘柄の良し悪しや売買とは関係ありません。
        </div>
      </div>
    </Overlay>
    {scene && <EvoCeremony evo={scene} onDone={() => setScene(null)} />}
  </>);
}
