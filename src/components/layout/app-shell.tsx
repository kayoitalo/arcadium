"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ESCUTA, SECTIONS, sectionFor } from "@/components/layout/sections";
import styles from "./app-shell.module.css";
import { LogoutButton } from "./logout-button";
import { useReducedMotion } from "framer-motion";
import { NavPen } from "./nav-pen";
import { useMenuNotes } from "./use-menu-notes";

/**
 * O cabeçalho do app: o nome e as telas, em texto. A tela atual é a que
 * está sublinhada — sem cor, porque cor aqui é só do amigo. Na barra ficam
 * três telas e "tua escuta", que abre as telas de números numa folha
 * pendurada; ajustes vai pro canto, com o Sair. No celular a fileira de
 * telas vira um botão com o nome da tela atual, e as telas abrem num
 * caderno por cima: a conversa fica com a tela.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const reduced = Boolean(useReducedMotion());
  const current = sectionFor(pathname);
  const [open, setOpen] = useState(false);
  const barRef = useRef<HTMLElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const [escuta, setEscuta] = useState(false);
  const escutaRef = useRef<HTMLDivElement>(null);
  const notes = useMenuNotes(open || escuta);
  const naEscuta = current.group === "escuta";
  const principais = SECTIONS.filter((section) => !section.group);
  const deEscuta = SECTIONS.filter((section) => section.group === "escuta");
  const daConta = SECTIONS.filter((section) => section.group === "conta");

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const measure = () => shellRef.current?.style.setProperty("--bar-h", `${bar.getBoundingClientRect().height}px`);
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    measure();
    return () => observer.disconnect();
  }, []);

  // trocou de tela, o caderno e a folha de "tua escuta" fecham
  useEffect(() => { setOpen(false); setEscuta(false); }, [pathname]);

  // a folha de "tua escuta" aberta: clique fora ou Esc fecha, e o foco volta pro botão
  useEffect(() => {
    if (!escuta) return;
    const fora = (event: PointerEvent) => { if (!escutaRef.current?.contains(event.target as Node)) setEscuta(false); };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setEscuta(false);
      escutaRef.current?.querySelector<HTMLElement>("button")?.focus();
    };
    document.addEventListener("pointerdown", fora);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", fora); window.removeEventListener("keydown", onKey); };
  }, [escuta]);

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
          {principais.map((section) => (
            <Link
              key={section.href}
              href={section.href}
              data-href={section.href}
              className={styles.link}
              aria-current={section.href === current.href ? "page" : undefined}
              data-label={section.label}
            >
              <span className={styles.linkTexto}>{section.label}</span>
            </Link>
          ))}
          {/* os teus números numa entrada só: numa tela deles, o botão leva o nome dela e o sublinhado da caneta */}
          <div ref={escutaRef} className={styles.escuta}>
            <button type="button" className={styles.link} data-href={naEscuta ? current.href : "#escuta"} data-label={naEscuta ? current.label : ESCUTA}
              aria-expanded={escuta} aria-controls="arcadium-escuta" aria-current={naEscuta ? "page" : undefined} onClick={() => setEscuta((value) => !value)}>
              <span className={styles.linkTexto}>{naEscuta ? current.label : ESCUTA}<span className={styles.seta} aria-hidden="true">▾</span></span>
            </button>
            {escuta && (
              <div id="arcadium-escuta" className={styles.folhaEscuta}>
                <p className={styles.folhaTitulo}>{ESCUTA}</p>
                <ul>
                  {deEscuta.map((section, index) => (
                    <li key={section.href} style={{ animationDelay: `${index * 40}ms` }}>
                      <Link href={section.href} aria-current={section.href === current.href ? "page" : undefined} onClick={() => setEscuta(false)}>
                        <span className={styles.folhaNome}>{section.label}</span>
                        {notes[section.href] && <span className={styles.folhaNota}>{notes[section.href]}</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          {/* o sublinhado é a caneta, em tinta: viaja da tela de antes até a nova */}
          <NavPen nav={navRef} current={current.href} reduced={reduced} />
        </nav>
        <div className={styles.logout}>
          {daConta.map((section) => (
            <Link key={section.href} href={section.href} className={styles.conta} aria-current={section.href === current.href ? "page" : undefined}>{section.label}</Link>
          ))}
          <LogoutButton />
        </div>
        <button ref={toggleRef} type="button" className={styles.menuToggle} aria-expanded={open} aria-controls="arcadium-caderno"
          onClick={() => setOpen((value) => !value)}>
          {open ? "fechar" : current.label} <span aria-hidden="true">{open ? "↑" : "↓"}</span>
        </button>
      </header>
      {open && (
        <nav ref={menuRef} id="arcadium-caderno" className={styles.caderno} aria-label="Telas">
          {/* o sumário do caderno: cada tela com uma linha do que ela guarda agora */}
          <ul>
            {SECTIONS.map((section, index) => (
              <li key={section.href} style={{ animationDelay: `${index * 45}ms` }} data-grupo={section.group}
                data-abre={section.group && SECTIONS[index - 1]?.group !== section.group ? (section.group === "escuta" ? ESCUTA : "conta") : undefined}>
                <Link href={section.href} aria-current={section.href === current.href ? "page" : undefined} onClick={() => setOpen(false)}>
                  <span className={styles.cadernoNome}>{section.label}</span>
                  {notes[section.href] && <span className={styles.cadernoNota}>{notes[section.href]}</span>}
                </Link>
              </li>
            ))}
          </ul>
          <div className={styles.cadernoFoot}><LogoutButton /></div>
        </nav>
      )}
      <main className={styles.page}>{children}</main>
    </div>
  );
}
