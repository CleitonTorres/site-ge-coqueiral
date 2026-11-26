import Image from 'next/image';
import Link from 'next/link';
import styles from './styles.module.css';

export default function AprenderHighlight({ projectPage = false }: { projectPage?: boolean }) {
  return (
    <section className={styles.highlight} aria-label="Aprender - Trilha Digital">
      <div className={styles.illustration}>
        <Image src="/images/projetos/escoteiro-dev/aprender-trilha-digital.png"
          width={236} height={193} alt="" sizes="(max-width: 640px) 236px, 300px" />
      </div>
      <div className={styles.content}>
        <span className={styles.eyebrow}>Projeto Escoteiro Dev</span>
        <h2>Aprender - Trilha Digital</h2>
        <p>Dê os primeiros passos na tecnologia. Acesse a plataforma do projeto Escoteiro Dev para aprender informática e programação básica.</p>
        <div className={styles.actions}>
          <a className={styles.primary} href="https://aprender.grupoescoteirocoqueiral.org.br/"
            target="_blank" rel="noopener noreferrer">
            Acessar a plataforma <span aria-hidden="true">↗</span>
            <span className={styles.srOnly}> (abre em nova aba)</span>
          </a>
          {!projectPage && <Link className={styles.secondary} href="/projetos/escoteiro-dev">Conheça o Escoteiro Dev →</Link>}
        </div>
      </div>
    </section>
  );
}
