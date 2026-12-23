# HubAI

Tutti i tuoi account Claude, ChatGPT e Gemini in un’unica finestra per Windows.

## Funzioni

- Più account per ogni servizio, ognuno con la propria sessione separata
- Schede, account fissati e scorciatoie (Ctrl+1…9, Ctrl+W, Ctrl+B)
- Salvataggio delle chat in Markdown in una vault Obsidian
- Aggiornamenti automatici dalle Release di GitHub
- Tema natalizio con neve (dalle Impostazioni)
- 5 lingue (inglese, italiano, russo, cinese, francese), scelte al primo avvio e modificabili dalle Impostazioni

## Avvio

Serve [Node.js LTS](https://nodejs.org).

```bash
npm install
npm start
```

Per creare l’installer su Windows: doppio clic su `CREA-EXE.bat`.

## Pubblicare una versione

1. Aumenta `version` in `package.json` e `package-lock.json` (`npm version 1.10.1 --no-git-tag-version`).
2. Fai commit e push.
3. Crea il tag con lo stesso numero:

```bash
git tag v1.10.1
git push origin v1.10.1
```

GitHub Actions compila l’installer e crea la Release. In alternativa usa `PUBBLICA.bat`.

L’app cerca gli aggiornamenti in `nagyadam262-oss/HubAi` (repository privato) e al primo avvio chiede un token con permesso di sola lettura sui contenuti. Non inserire mai token nei file del progetto.

## Nota

Progetto indipendente, non affiliato ad Anthropic, OpenAI o Google. Nomi e loghi appartengono ai rispettivi proprietari.
