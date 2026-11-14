# Adding questions

The question importer accepts JSON, CSV, and XLSX files. These formats add questions to the question bank; they do not import rosters or grades.

## JSON

Use an object with `schema_version` set to `1` and a `questions` array. Each question is an object. The sample file `templates/questions_sample.json` shows the full structure and types. Common properties include:

- `id` (string): unique question identifier.
- `family_id` (string): identifier for a related question family.
- `lecture_ids` (array): associated lecture identifiers.
- `question_group` and `difficulty_band` (strings).
- `prompt_en`, `prompt_vi`, and `context` (strings).
- `expected_key_points`, `acceptable_alternatives`, and `common_misconceptions` (arrays of strings).
- `rubric` (array of objects with `label`, `max`, and `expected`).
- `time_limit_seconds` (number), `integrated` (boolean), and `source_refs` (array of strings).

Additional supported question properties are illustrated in the sample JSON, including localized context and instructions, follow-up prompts, titles, case/task text, tables, glossary, review status, and timestamps.

## CSV

The CSV header names are the following, in the canonical order:

```text
id,family_id,lecture_ids,question_group,difficulty_band,prompt_en,prompt_vi,context,expected_key_points_json,rubric_json,source_refs_json,time_limit_seconds,integrated,full_question_json,context_vi,response_instructions,response_instructions_vi,optional_follow_up,optional_follow_up_vi,expected_key_points_vi_json,title_en,title_vi,case_intro_en,case_intro_vi,task_en,task_vi,tables_json,glossary_json
```

The JSON-suffixed columns contain JSON values encoded as CSV cells. `lecture_ids` is a comma-separated list of identifiers; `integrated` is a boolean value. `full_question_json`, when present, contains the complete question object. `templates/questions_sample.csv` is an example export; it includes an `index` column in addition to the question fields.

## XLSX

An XLSX workbook uses the same column names and question field conventions as CSV. Use a worksheet with one header row followed by one question per row. JSON-valued cells use the same encoding as the corresponding CSV fields. The sample CSV and JSON files describe the supported question fields.

## Validation and duplicate identifiers

The importer presents a validation preview so you can review accepted rows and validation problems before importing. Review the preview before confirming an import.

Questions whose `id` duplicates an existing question are skipped. They are never silently overwritten. Give each new question a unique `id` if it should be added.

Question files only contain question-bank data. Rosters and grades are never imported from question files. Do not include real student data or confidential questions in public contributions.
