# session-colors

A Claude Code mod that gives each session its own look, so you can tell your sessions apart at a glance. Type `/tint` and a color, and that session's view changes. Every session keeps its own setting, including after a restart.

## Install

In the Claude desktop app: click **+** next to the message box, then **Plugins**, then **Add marketplace**. Enter `Abtrifunyun/claude-session-colors`, then choose **Add plugin**.

At the prompt of a terminal session:

```
/plugin install session-colors --marketplace Abtrifunyun/claude-session-colors
```

From a shell:

```
claude plugin install session-colors --marketplace Abtrifunyun/claude-session-colors
```

## Commands

| Command | What it does |
| --- | --- |
| `/tint teal` | Tints the session. There are 64 named colors. |
| `/tint #ff8800` | Tints it with any hex code. |
| `/tint fade cobalt forest rust` | Fills the background with one solid color that slowly fades into the next. Takes 2 to 8 colors. |
| `/tint stripes cobalt forest rust` | Puts a striped gradient behind the session. Add `move` to make it drift. |
| `/tint fade sunset` | Uses a preset: rainbow, sunset, ocean, aurora, fire, candy or woods. Presets work with `fade` and `stripes`. |
| `/tint brightness 60` | Sets how bright the fade or stripes colors are, from 10 to 200. 100 is normal. |
| `/tint opacity 40` | Sets how solid the chat panel over a fade or stripes is, from 0 to 100. 70 is the default. |
| `/tint speed 5` | Sets how many seconds each color lasts in a fade or moving stripes, from 1 to 600. 1 is the fastest, 15 is the default. |
| `/tint list` | Lists every color with a sample of it. |
| `/tint off` | Goes back to the normal look. |

## Good to know

- The colors draw in the Claude desktop app. The mobile app should draw them too, but that hasn't been tested. In a terminal the command runs, but only `/tint list` shows any color.
- It changes the session's own view. It can't color the session's name in the sidebar.
- Tested on Windows with Claude Code 2.1.353 and 2.1.354.

## License

MIT, see [LICENSE](LICENSE). The two files `hooks/make-colors.js` and `hooks/make-colors.d.ts` are the exception: they are Anthropic's, copied unchanged from Claude Code's own kit for writing mods.
