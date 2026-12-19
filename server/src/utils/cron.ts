const FIELD_RANGES: ReadonlyArray<{ name: string; min: number; max: number }> = [
    { name: 'minute', min: 0, max: 59 },
    { name: 'hour', min: 0, max: 23 },
    { name: 'day of month', min: 1, max: 31 },
    { name: 'month', min: 1, max: 12 },
    { name: 'day of week', min: 0, max: 7 },
];

const CRON_ALIASES = new Set(['@yearly', '@annually', '@monthly', '@weekly', '@daily', '@midnight', '@hourly']);

function isValidCronSegment(segment: string, min: number, max: number): boolean {
    if (!segment) return false;
    const parts = segment.split(',');

    for (const part of parts) {
        const [rangePart, stepPart, ...extra] = part.split('/');
        if (extra.length > 0) return false;

        if (stepPart !== undefined) {
            if (!/^\d+$/.test(stepPart)) return false;
            const step = Number(stepPart);
            if (step < 1 || step > max) return false;
        }

        if (rangePart === '*') {
            continue;
        }

        if (rangePart.includes('-')) {
            const bounds = rangePart.split('-');
            if (bounds.length !== 2 || !/^\d+$/.test(bounds[0]) || !/^\d+$/.test(bounds[1])) {
                return false;
            }
            const start = Number(bounds[0]);
            const end = Number(bounds[1]);
            if (start < min || end > max || start > end) return false;
            continue;
        }

        if (!/^\d+$/.test(rangePart)) return false;
        const val = Number(rangePart);
        if (val < min || val > max) return false;
    }

    return true;
}

/**
 * Validates a standard 5-field cron expression (e.g. "*\/5 * * * *") or common cron alias.
 * Returns null if valid, or a descriptive validation error message.
 */
export function validateCronExpression(expr: string): string | null {
    const trimmed = expr.trim();
    if (!trimmed) {
        return 'cron must be a non-empty cron expression string';
    }

    if (CRON_ALIASES.has(trimmed.toLowerCase())) {
        return null;
    }

    const fields = trimmed.split(/\s+/);
    if (fields.length !== 5) {
        return 'cron must have exactly 5 fields (minute hour day month weekday), e.g. "*/5 * * * *"';
    }

    for (let i = 0; i < 5; i++) {
        const { name, min, max } = FIELD_RANGES[i];
        if (!isValidCronSegment(fields[i], min, max)) {
            return `Invalid cron ${name} field "${fields[i]}" (expected range ${min}-${max})`;
        }
    }

    return null;
}
