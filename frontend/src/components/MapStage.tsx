import { MapboxOverlay } from "@deck.gl/mapbox";
import maplibregl, { type Map } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { FLOORS, floorForZoom, type FloorId } from "../lib/echelon";
import { frameAt } from "../lib/interpolate";
import { buildFlowLayers, buildSceneLayers } from "../map/layers";
import { createBaseStyle } from "../map/style";
import type { Campaign } from "../types";

export type MapMode = "2d" | "3d";

interface Props {
  campaign: Campaign;
  date: string;
  mode: MapMode;
  onMode: (mode: MapMode) => void;
  selectedBattleId: string | null;
  onSelectBattle: (id: string) => void;
  selectedUnitId: string | null;
  onSelectUnit: (id: string) => void;
  onZoom: (zoom: number) => void;
}

const SKY_3D = {
  "sky-color": "#16120e",
  "horizon-color": "#3a2c22",
  "fog-color": "#10161a",
  "fog-ground-blend": 0.18,
  "horizon-fog-blend": 0.1,
  "sky-horizon-blend": 0.08,
  "atmosphere-blend": 0.35,
};

export function MapStage({
  campaign,
  date,
  mode,
  onMode,
  selectedBattleId,
  onSelectBattle,
  selectedUnitId,
  onSelectUnit,
  onZoom,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const overlayRef = useRef<MapboxOverlay | null>(null);
  const propsRef = useRef({
    campaign,
    date,
    mode,
    selectedBattleId,
    onSelectBattle,
    selectedUnitId,
    onSelectUnit,
    onZoom,
  });
  propsRef.current = {
    campaign,
    date,
    mode,
    selectedBattleId,
    onSelectBattle,
    selectedUnitId,
    onSelectUnit,
    onZoom,
  };
  const [floorId, setFloorId] = useState<FloorId>("camp");
  const lastFloorRef = useRef<FloorId | "">("");
  const [ready, setReady] = useState(false);
  const [terrainOk, setTerrainOk] = useState(true);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const fontsReady = useRef(false);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    let cancelled = false;
    const map = new maplibregl.Map({
      container: node,
      style: createBaseStyle(),
      center: [127.2, 39.1],
      zoom: 5.8,
      minZoom: 5.15,
      maxZoom: 11,
      pitch: 0,
      bearing: 0,
      maxPitch: 72,
      attributionControl: false,
      dragRotate: false,
      maxBounds: [
        [122.8, 32.6],
        [131.4, 43.6],
      ],
      canvasContextAttributes: { antialias: true, preserveDrawingBuffer: true },
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true, showCompass: true }), "top-right");
    const overlay = new MapboxOverlay({ interleaved: false, layers: [] });
    mapRef.current = map;
    overlayRef.current = overlay;

    map.on("load", () => {
      if (cancelled) return;
      try {
        map.setTerrain({ source: "dem", exaggeration: 0.4 });
      } catch (error) {
        console.warn(error);
      }
      map.addControl(overlay);
      const [west, south, east, north] = campaign.meta.bbox;
      map.fitBounds(
        [
          [west, south],
          [east, north],
        ],
        { padding: 56, duration: 0 },
      );
      setReady(true);
    });
    map.on("error", (event) => {
      const message = String(event.error?.message ?? event.error ?? "");
      // Aborted terrain tiles during a camera move surface as decode errors.
      if (/tile|fetch|ajax|dem|decode|could not be decoded/i.test(message)) return;
      console.error(event.error);
    });
    map.on("click", (event) => {
      const unitHit = overlay.pickObject({
        x: event.point.x,
        y: event.point.y,
        radius: 16,
        layerIds: ["unit-marks"],
      });
      const unit = unitHit?.object as { id?: string } | undefined;
      if (unit?.id) {
        propsRef.current.onSelectUnit(unit.id);
        return;
      }
      const hit = overlay.pickObject({ x: event.point.x, y: event.point.y, radius: 4 });
      const object = hit?.object as { id?: string } | undefined;
      if (hit?.layer?.id === "battle-areas" && object?.id) {
        propsRef.current.onSelectBattle(object.id);
      }
    });

    let frame = 0;
    let lastKey = "";
    let baseLayers: ReturnType<typeof buildSceneLayers> = [];
    const tick = (now: number) => {
      try {
        const current = propsRef.current;
        const view = mapRef.current;
        const deck = overlayRef.current;
        if (view && deck && view.isStyleLoaded()) {
          const zoom = view.getZoom();
          const showLabels = fontsReady.current;
          const floor = floorForZoom(zoom);
          if (floor.id !== lastFloorRef.current) {
            lastFloorRef.current = floor.id;
            setFloorId(floor.id);
            current.onZoom(zoom);
          }
          const key = `${current.date}|${current.selectedBattleId}|${current.selectedUnitId}|${Math.round(zoom * 4)}|${showLabels ? 1 : 0}`;
          if (key !== lastKey) {
            baseLayers = buildSceneLayers(
              current.campaign,
              frameAt(current.campaign, current.date),
              zoom,
              current.selectedBattleId,
              showLabels,
              current.selectedUnitId,
            );
            lastKey = key;
          }
          const model = frameAt(current.campaign, current.date);
          deck.setProps({
            layers: [...baseLayers, ...buildFlowLayers(model.arrows, now, zoom, showLabels)],
          });
        }
      } catch (error) {
        console.error(error);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    void document.fonts
      .load('500 48px "Noto Serif SC"')
      .then(() => document.fonts.load('600 48px "Noto Serif SC"'))
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) fontsReady.current = true;
      });

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      map.remove();
      mapRef.current = null;
      overlayRef.current = null;
    };
    // Map instance is created once. Campaign identity is stable after load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/geo/terrain-manifest.json")
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("manifest"))))
      .then((manifest: { probe?: string }) => fetch(manifest.probe ?? "/tiles/terrarium/6/54/24.png"))
      .then((response) => {
        if (!cancelled) setTerrainOk(response.ok);
      })
      .catch(() => {
        if (!cancelled) setTerrainOk(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const to3d = mode === "3d";
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reduce ? 0 : 1500;
    map.easeTo({
      pitch: to3d ? 62 : 0,
      bearing: to3d ? -20 : 0,
      duration,
      easing: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
    });
    const from = map.getTerrain()?.exaggeration ?? (to3d ? 0.4 : 1.7);
    const to = to3d ? 1.7 : 0.4;
    const started = performance.now();
    const step = (now: number) => {
      const progress = duration === 0 ? 1 : Math.min(1, (now - started) / duration);
      const eased = progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2;
      map.setTerrain({ source: "dem", exaggeration: from + (to - from) * eased });
      if (map.getLayer("hillshade")) {
        map.setPaintProperty("hillshade", "hillshade-exaggeration", to3d ? 0.28 : 0.62);
      }
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    if (to3d) {
      map.dragRotate.enable();
      map.setSky(SKY_3D);
    } else {
      map.setSky({ "atmosphere-blend": 0, "fog-ground-blend": 0 });
      map.once("moveend", () => {
        if (modeRef.current === "2d") map.dragRotate.disable();
      });
    }
  }, [mode, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !selectedBattleId) return;
    const battle = campaign.battles.find((item) => item.id === selectedBattleId);
    if (!battle) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.flyTo({
      center: battle.center,
      zoom: battle.zoom,
      bearing: modeRef.current === "3d" ? -20 : 0,
      pitch: modeRef.current === "3d" ? 62 : 0,
      duration: reduce ? 0 : 1600,
      essential: true,
    });
  }, [selectedBattleId, ready, campaign]);

  return (
    <div className="map-wrap">
      <div ref={containerRef} className="map" />
      <div className="map-grain" />
      <div className="map-vignette" />
      <div className="plate">
        <div>
          <div className="plate-kicker">朝鲜半岛</div>
          <div className="plate-title">战场态势</div>
        </div>
        <div className="modes" role="group" aria-label="地图模式">
          <button type="button" className={mode === "2d" ? "on" : ""} onClick={() => onMode("2d")}>
            平面态势
          </button>
          <button type="button" className={mode === "3d" ? "on" : ""} onClick={() => onMode("3d")}>
            三维沙盘
          </button>
        </div>
        {mode === "3d" ? <p className="plate-hint">拖拽旋转，右键调整俯仰</p> : null}
      </div>
      <div className="floors" role="tablist" aria-label="建制楼层">
        {FLOORS.map((floor) => (
          <button
            key={floor.id}
            type="button"
            role="tab"
            aria-selected={floor.id === floorId}
            className={floor.id === floorId ? "on" : ""}
            onClick={() => {
              const map = mapRef.current;
              if (!map) return;
              lastFloorRef.current = floor.id;
              setFloorId(floor.id);
              const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
              const center = map.getCenter();
              map.easeTo({
                zoom: floor.zoom,
                center: floor.id === "camp" ? [127.05, 39.15] : [center.lng, center.lat],
                bearing: modeRef.current === "3d" ? -20 : 0,
                pitch: modeRef.current === "3d" ? 62 : 0,
                duration: reduce ? 0 : 900,
              });
            }}
          >
            <i />
            {floor.label}
          </button>
        ))}
      </div>
      <ul className="legend">
        <li><i className="swatch red" />中朝</li>
        <li><i className="swatch blue" />联合国军</li>
        <li><b className="badge cpv">志</b>志愿军</li>
        <li><b className="badge kpa">朝</b>人民军</li>
        <li><b className="badge us">美</b>美军</li>
        <li><b className="badge uk">英</b>英联邦</li>
        <li><b className="badge rok">韩</b>韩军</li>
        <li><i className="swatch sand" />战线</li>
        <li><i className="swatch brass" />三八线</li>
        <li><i className="swatch ivory" />军事分界线</li>
      </ul>
      <div className="map-foot">
        {campaign.meta.sample ? <span className="watermark">示例标绘 · 位置未经考证</span> : null}
        {!terrainOk ? (
          <span className="terrain-warn">未找到本地地形。请先运行 prepare_map_data.py，平面岸线仍可使用。</span>
        ) : (
          <span className="credit">海岸 Natural Earth · 地形 Terrarium</span>
        )}
      </div>
    </div>
  );
}
