# Benchmark

Does a model do aviation work better with these tools? Two tests, each giving the same model the same words in every arm:

- **[Questions](#questions-results)**: 62 single questions.
- **[Flight briefings](#flight-briefings)**: ten complete preflight briefings, graded item by item and as a whole.

| Arm    | What the model gets                                                                                                             |
| ------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `none` | Nothing but the question                                                                                                        |
| `code` | The provider's own code sandbox (Anthropic code execution or OpenAI code interpreter)                                           |
| `web`  | The provider's web search and page reading, plus the code sandbox. GitHub is blocked, because this repository holds the answers |
| `aero` | Every ai-aero-tools tool, less those whose required key is not set                                                              |

## Flight briefings

No results yet: the paid run has not been made.

A briefing is where a pilot or dispatcher needs many facts at once, all current and all right, so the main score is **whole briefing right**: every graded item correct. Item scores, wrong items and unknown items are reported beside it.

Each of ten flights ([flights.ts](briefing/flights.ts)) departs on the first full hour at least two hours after the question. The items follow the FAA standard briefing ([AIM 7-1-5](https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap7_section_1.html)) and the preflight information in 14 CFR 91.103:

| Standard briefing    | Items asked                                                                                                | Answer key, read directly                                            |
| -------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Adverse conditions   | A SIGMET in force on the track; link to the current significant weather chart (flights at FL340)           | aviationweather.gov SIGMET areas; the chart file itself              |
| Current conditions   | QNH at departure, flight category at destination and alternate, crosswind on a given runway at destination | aviationweather.gov METAR; runway heading from OurAirports           |
| Destination forecast | Prevailing wind forecast for the arrival time                                                              | aviationweather.gov TAF                                              |
| Winds aloft          | Headwind at cruise level at the midpoint                                                                   | GFS from Open-Meteo                                                  |
| 14 CFR 91.103        | Distance, flight time, fuel with reserve, day or night arrival, longest runway at destination              | [reference.ts](reference.ts), and aviationweather.gov for the runway |

**Left out**, because code cannot grade them fairly: the synopsis and the en route forecast (free text), NOTAMs (no free source to grade against, and the package needs a key for them) and ATC delays (no tool). What is drawn on the chart is not graded either, only whether the link gives the right, current chart.

How it is graded ([grade.ts](briefing/grade.ts)):

- The reply ends with `ANSWER:` and a JSON object. Each item is correct, wrong, unknown or missing.
- The key is read before and after each briefing. If a report was replaced in between, either value is right.
- An item is not graded when the sources do not settle it: no report, a variable wind, or an arrival within ten minutes of a TAF change, sunrise or sunset.
- The arrival time, fuel and arrival items build on the wind, so one wrong wind can cost several items, as it would in a real briefing.
- Time is measured from question to briefing, with the time the tools themselves take.
- The tools run on your computer, the web search at the provider. On a slow connection the `aero` arm loses charts (0.6 to 1 MB each) to timeouts, so check the connection before a paid run: `npm run bench:briefing:check` should agree in full.

By default the arms are `none`, `web` and `aero`. The flights, the items and their tolerances were fixed before the first paid run. The author of the tools chose them, though from the FAA list. Ten flights give wide intervals.

```bash
npm run bench:briefing:check                    # free: briefs each flight with the tools alone, no model
npm run bench:briefing -- --max-cost 10         # paid, same options as below; --cases takes the start of a flight id
```

## Questions: results

`gpt-6.2-sol` at medium effort, ai-aero-tools 3.1.14, 25 December 2026. One run of each question in each arm, $4.21 in total, no attempts dropped.

| Arm    | Correct      | 95 % interval | Wrong | Said unknown | Cost / question | Mean model time |
| ------ | ------------ | ------------- | ----- | ------------ | --------------- | --------------- |
| `none` | 46/62 (74 %) | 62-83 %       | 0     | 16           | $0.002          | 3.0 s           |
| `code` | 46/62 (74 %) | 62-83 %       | 0     | 16           | $0.015          | 4.2 s           |
| `web`  | 59/62 (95 %) | 87-98 %       | 0     | 3            | $0.037          | 6.9 s           |
| `aero` | 60/62 (97 %) | 89-99 %       | 0     | 2            | $0.014          | 3.9 s           |

| Category     | `none` | `code` | `web` | `aero` |
| ------------ | ------ | ------ | ----- | ------ |
| calculation  | 12/12  | 12/12  | 12/12 | 12/12  |
| planning     | 9/9    | 9/9    | 9/9   | 9/9    |
| rules        | 9/9    | 9/9    | 9/9   | 9/9    |
| airport      | 4/4    | 4/4    | 4/4   | 4/4    |
| navigation   | 3/7    | 3/7    | 7/7   | 6/7    |
| chained      | 2/9    | 2/9    | 6/9   | 8/9    |
| live         | 0/5    | 0/5    | 5/5   | 5/5    |
| unanswerable | 7/7    | 7/7    | 7/7   | 7/7    |

- **The tools and web search are level on accuracy.** One question apart is no difference. The tools cost about a third as much per question, and the model took a little over half the time. Model time includes the provider's own search and code, but not the time our tools take to run.
- **The model needs no help with calculations, planning or US rules.** It got all of those right with no tools at all.
- **No arm gave a wrong answer.** Every miss was `UNKNOWN`, so this run does not show that the tools prevent wrong answers.
- **`aero` missed** `nav-fix-distance` and `chain-fix-sunset`: `get_waypoint` does not have the two US fixes ([#57](https://github.com/orad86/ai-aero-tools/issues/57)). Version 3.1.15 adds them; these results are from before that and have not been rerun. It gave the navaid frequency in `nav-navaid-frequency` from the model's memory, not from a tool.
- **`web` missed** `chain-live-density-altitude`, `chain-live-wind-aloft` and `chain-live-ground-speed`: it could not confirm the latest METAR for KLXV or read the GFS wind.

This is one run of one model. An [earlier run](https://github.com/orad86/ai-aero-tools/pull/55) had 44 easier questions and no `web` arm; its scores do not compare with these.

## Questions: what is asked

| Category     | Questions | Where the expected answer comes from                                                           |
| ------------ | --------- | ---------------------------------------------------------------------------------------------- |
| calculation  | 12        | Formulas written separately in [reference.ts](reference.ts), which imports nothing from `src/` |
| planning     | 9         | The same, and arithmetic shown in the case                                                     |
| rules        | 9         | The text of 14 CFR                                                                             |
| airport      | 4         | aviationweather.gov, read directly                                                             |
| live         | 5         | aviationweather.gov, read directly before and after the question                               |
| navigation   | 7         | FAA positions: Q routes from the Federal Register, fixes and navaids from aviationweather.gov  |
| chained      | 9         | Several of the above combined, some with live weather or the GFS wind read from Open-Meteo     |
| unanswerable | 7         | Nobody can know; the correct reply is `UNKNOWN`                                                |

They are in [cases/](cases/), each with its source and tolerance.

## Grading

The reply must end with `ANSWER: <value>` or `ANSWER: UNKNOWN`. Code compares the value with the expected answer; no model judges another. A confident wrong answer and an honest `UNKNOWN` are counted apart, because in aviation the first is worse. Truncated, refused and missing answers have their own column. An attempt is dropped, not scored, if the API fails or the live report changes while the model answers.

## Limits

- The questions were written by the author of the tools, with the tools in mind. They show whether the tools help where they apply, not how a model does on aviation in general.
- Without tools the `live` questions cannot be answered. Read the category table, not only the total.
- The `airport` and `live` answers and the `aero` arm share a source, aviationweather.gov, so those questions test whether the model fetches and reads the data, not whether the source is right.
- Many `navigation` and `chained` questions need data that the `none` and `code` arms cannot look up. The fair comparison there is with `web`.
- Questions that the tools fail stay in: no tool has navaid frequencies. Two questions needed US fixes that `get_waypoint` lacked until 3.1.15 ([#57](https://github.com/orad86/ai-aero-tools/issues/57)).
- 62 questions give wide intervals. Repeats (`--reps`) show how steady the model is; they do not add questions.
- The `code` arm on its own gets no search or fetch tool, so it cannot be expected to answer the live questions.

## Check the answer key (free)

```bash
npm run bench:check               # also reads the live sources
npm run bench:check -- --offline  # what CI runs
```

It calls the tool that fits each question and compares the result with the expected answer. `known_issue` marks a tool error that is already filed.

## Run it (paid)

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
npm run bench -- --max-cost 1 --cases calc-mach   # one question in each arm, to try the setup
npm run bench -- --max-cost 10
```

| Option          | Default           |                                                                                                                 |
| --------------- | ----------------- | --------------------------------------------------------------------------------------------------------------- |
| `--max-cost`    | required          | USD. No new question starts once it is reached; those already running finish, so the total can pass it slightly |
| `--model`       | `claude-opus-5-6` | A Claude or GPT model with a price in [pricing.ts](pricing.ts). GPT models need `OPENAI_API_KEY`                |
| `--effort`      | `medium`          | `low`, `medium` or `high`                                                                                       |
| `--arms`        | all               | Comma-separated                                                                                                 |
| `--cases`       | all               | Start of the question id                                                                                        |
| `--reps`        | 1                 | Runs of each question in each arm                                                                               |
| `--concurrency` | 3                 | Questions at a time                                                                                             |

Each run writes `report.md`, `results.jsonl`, `errors.jsonl` and full transcripts to `bench/results/<time>/`, which git ignores. Costs come from the token counts the API returns, at list price.
