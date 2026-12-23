"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CLASSICO, GRUPOS, sectionFor, telasDe, type Section } from "@/components/layout/sections";
import styles from "./app-shell.module.css";
import { LogoutButton } from "./logout-button";
import { useReducedMotion } from "framer-motion";
import { NavPen } from "./nav-pen";
import { useMenuNotes } from "./use-menu-notes";
import { useAmigo, useVisita } from "./visita";

/**
 * O cabeçalho do app: o nome e as telas, em texto. A tela atual é a que
 * está sublinhada — sem cor, porque cor aqui é só do amigo. Na barra ficam
 * a conversa, "o clássico" (que pendura o jornal, a sala e a estante), descobrir
 * e "tua escuta", que abre as telas de números numa folha pendurada; ajustes vai pro canto, com o Sair. No celular a fileira de
 * telas vira um botão com o nome da tela atual, e as telas abrem num
 * caderno por cima: a conversa fica com a tela.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const visita = useVisita();
  const amigo = useAmigo();
  // na visita, o descobrir e os ajustes somem da barra e do caderno; pro amigo, fica só o Clássico
  const telas = telasDe(amigo ? "amigo" : visita ? "visita" : "dono");
  const router = useRouter();
  const reduced = Boolean(useReducedMotion());
  const current = sectionFor(pathname);
  const [open, setOpen] = useState(false);
  const barRef = useRef<HTMLElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  // a folha pendurada aberta: a do clássico ou a de "tua escuta"
  const [folha, setFolha] = useState<"classico" | "escuta" | null>(null);
  const folhaRef = useRef<HTMLDivElement>(null);
  const notes = useMenuNotes(open || folha !== null, amigo ? "amigo" : visita ? "visita" : "dono");
  // o amigo fora do Clássico volta pra ele: as outras telas são a escuta do dono, e a API nem responde
  // antes do guia de entrada, nem a sala nem a estante têm o que mostrar: o primeiro disco sai no jornal
  const foraDoClassico = amigo !== null && (current.group !== "classico" || (!amigo.cadernos.length && pathname !== "/classicos"));
  useEffect(() => { if (foraDoClassico) router.replace("/classicos"); }, [foraDoClassico, router]);
  const daConta = telas.filter((section) => section.group === "conta");
  // a barra na ordem das telas, com cada grupo virando uma entrada só no lugar da primeira tela dele
  const barra: Array<Section | "classico" | "escuta"> = [];
  for (const section of telas) {
    if (section.group === "conta") continue;
    if (!section.group) barra.push(section);
    else if (!barra.includes(section.group)) barra.push(section.group);
  }

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const measure = () => shellRef.current?.style.setProperty("--bar-h", `${bar.getBoundingClientRect().height}px`);
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    measure();
    return () => observer.disconnect();
  }, []);

  // trocou de tela, o caderno e a folha pendurada fecham
  useEffect(() => { setOpen(false); setFolha(null); }, [pathname]);

  // a folha pendurada aberta: clique fora ou Esc fecha, e o foco volta pro botão
  useEffect(() => {
    if (!folha) return;
    const fora = (event: PointerEvent) => { if (!folhaRef.current?.contains(event.target as Node)) setFolha(null); };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setFolha(null);
      folhaRef.current?.querySelector<HTMLElement>("button")?.focus();
    };
    document.addEventListener("pointerdown", fora);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", fora); window.removeEventListener("keydown", onKey); };
  }, [folha]);

  // aberto: a página atrás não rola, Esc fecha e o foco volta pro botão
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    menuRef.current?.querySelector<HTMLElement>("a")?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => { root.style.overflow = previous; window.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div ref={shellRef} className={styles.shell}>
      <header id="arcadium-header" ref={barRef} className={styles.bar}>
        <Link href="/overview" className={styles.wordmark} aria-label="Arcadium, voltar para a conversa">
          arcadium
        </Link>
        <nav ref={navRef} className={styles.nav} aria-label="Telas">
          {barra.map((entrada) => {
            if (typeof entrada !== "string") return (
              <Link key={entrada.href} href={entrada.href} data-href={entrada.href} className={styles.link}
                aria-current={entrada.href === current.href ? "page" : undefined} data-label={entrada.label}>
                <span className={styles.linkTexto}>{entrada.label}</span>
              </Link>
            );
            // um grupo numa entrada só: numa tela dele, o botão leva o sublinhado da caneta; na escuta, também o nome dela
            const dentro = current.group === entrada, doGrupo = telas.filter((section) => section.group === entrada);
            const nome = dentro && entrada === "escuta" ? current.label : GRUPOS[entrada];
            const aberta = folha === entrada;
            return (
              <div key={entrada} ref={aberta ? folhaRef : undefined} className={styles.escuta}>
                <button type="button" className={styles.link} data-href={dentro ? current.href : `#${entrada}`} data-label={nome}
                  aria-expanded={aberta} aria-controls={`arcadium-${entrada}`} aria-current={dentro ? "page" : undefined} onClick={() => setFolha(aberta ? null : entrada)}>
                  <span className={styles.linkTexto}>{nome}<span className={styles.seta} aria-hidden="true">▾</span></span>
                </button>
                {aberta && (
                  <div id={`arcadium-${entrada}`} className={styles.folhaEscuta} data-grupo={entrada}>
                    <p className={styles.folhaTitulo}>{GRUPOS[entrada]}</p>
                    <ul>
                      {doGrupo.map((section, index) => (
                        <li key={section.href} style={{ animationDelay: `${index * 40}ms` }}>
                          <Link href={section.href} aria-current={section.href === current.href ? "page" : undefined} onClick={() => setFolha(null)}>
                            <span className={styles.folhaNome}>{section.label}</span>
                            {notes[section.href] && <span className={styles.folhaNota}>{notes[section.href]}</span>}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}
          {/* o sublinhado é a caneta, em tinta: viaja da tela de antes até a nova */}
          <NavPen nav={navRef} current={current.href} reduced={reduced} />
        </nav>
        <div className={styles.logout}>
          {daConta.map((section) => (
            <Link key={section.href} href={section.href} className={styles.conta} aria-current={section.href === current.href ? "page" : undefined}>{section.label}</Link>
          ))}
          <LogoutButton visita={visita !== null} />
        </div>
        <button ref={toggleRef} type="button" className={styles.menuToggle} aria-expanded={open} aria-controls="arcadium-caderno"
          onClick={() => setOpen((value) => !value)}>
          {open ? "fechar" : current.group === "classico" ? `${CLASSICO} · ${current.label}` : current.label} <span aria-hidden="true">{open ? "↑" : "↓"}</span>
        </button>
      </header>
      {open && (
        <nav ref={menuRef} id="arcadium-caderno" className={styles.caderno} aria-label="Telas">
          {/* o sumário do caderno: cada tela com uma linha do que ela guarda agora */}
          <ul>
            {telas.map((section, index) => (
              <li key={section.href} style={{ animationDelay: `${index * 45}ms` }} data-grupo={section.group}
                data-abre={telas[index - 1]?.group !== section.group ? (!section.group ? "" : section.group === "conta" ? "conta" : GRUPOS[section.group]) : undefined}>
                <Link href={section.href} aria-current={section.href === current.href ? "page" : undefined} onClick={() => setOpen(false)}>
                  <span className={styles.cadernoNome}>{section.label}</span>
                  {notes[section.href] && <span className={styles.cadernoNota}>{notes[section.href]}</span>}
                </Link>
              </li>
            ))}
          </ul>
          <div className={styles.cadernoFoot}><LogoutButton visita={visita !== null} /></div>
        </nav>
      )}
      {visita && (
        <p className={styles.visita} role="note">
          <span className={styles.visitaMarca}>visita</span> Tu tá vendo a escuta {visita.dono ? `de ${visita.dono}` : "de outra pessoa"}. Só olhar: o que toca agora e as últimas horas ficam de fora.
        </p>
      )}
      {amigo && (
        <p className={styles.visita} role="note">
          <span className={styles.visitaMarca}>amigo</span> O Clássico aqui é teu{amigo.dono ? `, a convite de ${amigo.dono}` : ""}: o mesmo jornal, com a fila dos cadernos que tu escolheu e o placar só teu. Ouviu uma faixa? Marca "ouvi" no boletim.
        </p>
      )}
      <main className={styles.page}>{foraDoClassico ? null : children}</main>
    </div>
  );
}
