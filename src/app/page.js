import LoginForm from "@/components/LoginForm";
import { FIGURES } from "@/components/WalkingFigures";
import styles from "./page.module.css";

export default function Home() {
  const [FigureA, FigureB, FigureC, FigureD] = FIGURES;

  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <span className={styles.wordmark}>PayEdu</span>
      </header>

      <main className={styles.stage}>
        <div className={styles.figures} aria-hidden="true">
          <FigureA className={`${styles.figure} ${styles.figurePrimary}`} />
          <FigureB className={`${styles.figure} ${styles.figureAccent}`} />
        </div>

        <div className={styles.cardArea}>
          <LoginForm />
        </div>

        <div className={styles.figures} aria-hidden="true">
          <FigureC className={`${styles.figure} ${styles.figureGreen}`} />
          <FigureD className={`${styles.figure} ${styles.figureDark}`} />
        </div>
      </main>
    </div>
  );
}
