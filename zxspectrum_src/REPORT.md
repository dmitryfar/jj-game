# Jumping Jack (Spectrum) extraction notes

Source: `JUMPJACK.TAP`

## Tape blocks
- Block 0: BASIC header (program name `J'PING J'K`, length 2984, autostart line 1)
- Block 1: BASIC program bytes (2984 bytes)
- Block 2: Raw CODE payload (8820 bytes, **no ROM header** – loaded by machine code from REM)

## BASIC loader
- The first line (line 1) is a giant `REM` that contains machine code.
- Loader entrypoint: `RANDOMIZE USR 25046` (0x61D6) — code starts inside REM (offset 1286 into `rem_data.bin`).

## Main machine-code payload
- `block2_data_raw.bin` is treated as a contiguous memory image loaded at **0xC000** (49152).
  - This is inferred by maximum self-reference score and by the BASIC calling `USR 54000` (0xD2F0), which lies inside 0xC000..0xE274.
- Entry to game: `RANDOMIZE USR 54000` (0xD2F0).

File: `payload_C000.bin` (8820 bytes), address range:
- 0xC000 .. 0xE273

## Graphics / sprites (tile candidates)
Spectrum-style 8x8 tiles (8 bytes per tile) are present in:
- `rem_data.bin` offsets 0..872 (address 0x5CD0..0x6027) — see `rem_tiles.png`
- `payload_C000.bin` offset 0x2000 (8192) .. end (address 0xE000..0xE273) — see `payload_sprites_tiles.png`
- `payload_C000.bin` around address **0xCD01** (offset 3329) — see `tiles_at_CD01.png`

Raw tile bytes exported in `sprites_tiles.json`.

## Where level/hole logic probably lives
At the moment я **не могу честно назвать готовые “таблицы уровней”** как в явном массиве X-координат.
В этом дампе игра, похоже, использует **процедурное движение лунок** (как ты описывал: переход вверх/вниз при достижении границы), а сложность/скорости — через небольшие константы в коде.

Чтобы вытащить таблицы точно “как данные”, нужно:
1) дизассемблировать и пометить участки данных vs кода в `payload_C000.bin`,
2) найти структуру состояния лунок (скорее всего массив структур: x, row, dir),
3) найти, как инкрементится “stage/speed” и где хранится таблица задержек.

Я уже нашёл много мест, где код обращается к адресу **0xE0C0** (внутри региона спрайтов) — это похоже на таблицу/указатель на тайлы.

Если хочешь — я сделаю следующий шаг: автоматический “semi-disasm map” (граф переходов + список констант/таблиц) и уже оттуда вытащу **конкретные массивы** (скорости/таблицы).


## Findings: state struct (IX) and movement wrap
- Game uses an `IX`-based state struct. In init code near 0xD2B7, it sets various fields with `LD (IX+off),imm`.
- Notable fields inferred from init:
  - (IX+08) = 0x00  → row/index (likely current platform row)
  - (IX+09) = 0xEA  → X position (low 5 bits used, so start x ≈ 10)
  - (IX+0C) = 0x06  → **lives = 6** (matches original)
  - Several timer/flags near (IX+F4..), (IX+FC..)

- Hole/player X wrap routine around **0xD874..0xD899**:
  - Takes (IX+09), masks with AND 0x1F (range 0..31)
  - If equals 0x1F, adjusts by ±0x1F to wrap
  - Shows classic ZX-style modulo-32 horizontal movement logic.
