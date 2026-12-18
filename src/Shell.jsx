import React, { useState, useEffect, useRef } from "react";
import {
  House,
  Layers,
  Heart,
  ListMusic,
  Search,
  Sun,
  Moon,
  Settings2,
  ImagePlus,
  Monitor,
  SkipBack,
  SkipForward,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Music2,
  X,
} from "lucide-react";
import { Artwork } from "./library/Artwork";
import logo from "./logo.png";

function Action({ icon: Icon, title, label, active, ...props }) {
  return (
    <button className={active ? "active" : ""} title={title} aria-label={title} {...props}>
      <Icon size={19} />
      {label && <span>{label}</span>}
    </button>
  );
}
export function Header({ page, panel, open, navigate, scheme, toggleTheme, project }) {
  const home = () => navigate("home");
  return (
    <header>
      <button className="brand" onClick={home} title="Ir al inicio">
        <img alt="" src={logo} />
        Seven7Him
      </button>
      <div className="primary-nav">
        <Action
          icon={House}
          title="Inicio"
          label="Inicio"
          onClick={home}
          active={page === "home" && !panel}
        />
        <Action
          icon={Layers}
          title="Biblioteca multimedia"
          label="Biblioteca"
          onClick={() => navigate("library")}
          active={page === "library" && !panel}
        />
        <Action
          icon={ListMusic}
          title="Mis listas"
          label="Mis listas"
          onClick={() => open("Mi lista")}
          active={panel === "Mi lista"}
        />
        <Action
          icon={Heart}
          title="Favoritos"
          label="Favoritos"
          onClick={() => open("Favoritos")}
          active={panel === "Favoritos"}
        />
      </div>
      <i />
      <div className="utilities">
        <Action icon={Search} title="Buscar himnos" onClick={() => open("Buscar")} />
        <Action icon={ImagePlus} title="Fondos" onClick={() => open("Fondos")} />
        <Action icon={Settings2} title="Herramientas" onClick={() => open("Herramientas")} />
        <Action
          icon={scheme === "dark" ? Sun : Moon}
          title={scheme === "dark" ? "Modo claro" : "Modo oscuro"}
          onClick={toggleTheme}
        />
      </div>
      <button className="gold project" title="Proyectar" onClick={project}>
        <Monitor size={18} />
        <span>Proyectar</span>
      </button>
    </header>
  );
}
const time = (n) => Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
export function MiniPlayer({
  track,
  title,
  player,
  playing,
  prev,
  next,
  volume,
  setVolume,
  show,
  stop,
  toggle,
  low,
  onSeek,
}) {
  const [seek, setSeek] = useState([0, 0]),
    saved = useRef(1);
  useEffect(() => {
    const media = player.current;
    if (!media) return;
    const read = () =>
      setSeek([media.currentTime || 0, Number.isFinite(media.duration) ? media.duration : 0]);
    const events = ["timeupdate", "durationchange", "loadedmetadata", "emptied"];
    events.forEach((k) => media.addEventListener(k, read));
    read();
    return () => events.forEach((k) => media.removeEventListener(k, read));
  }, [track, player, title]);
  const [seconds, duration] = seek;
  return (
    <div className="mini">
      <button title="Volver al reproductor" className="mini-title" onClick={show}>
        <span className="mini-art">{track ? <Artwork item={track} low={low} /> : <Music2 />}</span>
        <strong>{title}</strong>
      </button>
      <div className="mini-controls">
        <button className="bare" title="Anterior" disabled={!prev} onClick={prev}>
          <SkipBack />
        </button>
        <button className="gold play" title={playing ? "Pausar" : "Reproducir"} onClick={toggle}>
          {playing ? <Pause /> : <Play />}
        </button>
        <button className="bare" title="Siguiente" disabled={!next} onClick={next}>
          <SkipForward />
        </button>
      </div>
      <span className="mini-times">
        {time(seconds)} / {time(duration)}
      </span>
      <input
        type="range"
        aria-label="Posición actual"
        value={seconds}
        min={0}
        max={duration}
        step=".1"
        disabled={!duration}
        onChange={(e) => {
          player.current.currentTime = +e.target.value;
          onSeek();
        }}
      />
      <div className="mini-volume">
        <button
          className="bare"
          title={volume ? "Silenciar" : "Restaurar sonido"}
          onClick={() => {
            if (volume) saved.current = volume;
            setVolume(volume ? 0 : saved.current);
          }}
        >
          {volume ? <Volume2 /> : <VolumeX />}
        </button>
        <input
          type="range"
          aria-label="Volumen"
          min={0}
          max={1}
          step=".01"
          value={volume}
          onChange={(e) => setVolume(+e.target.value)}
        />
        <button
          type="button"
          className="bare mini-stop"
          title="Detener y cerrar"
          aria-label="Detener y cerrar"
          onClick={stop}
        >
          <X />
        </button>
      </div>
    </div>
  );
}
