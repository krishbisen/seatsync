import { MINUTE_OPTIONS, buildHourOptions, from12Hour, to12Hour } from '../../utils/datetime';

const MERIDIEMS = ['AM', 'PM'];

/**
 * Hour + minute + AM/PM pickers. The value stays a 24-hour "HH:MM" string so the
 * rest of the app (and the API) never has to parse a meridiem.
 */
export default function TimeSelect({ id, value, onChange, open, close, disabled = false }) {
  const { hour12, minute, meridiem } = to12Hour(value);
  const allowed = new Set(buildHourOptions(open, close).map((option) => option.hour24));

  const hourChoices = Array.from({ length: 12 }, (_, index) => index + 1).map((h12) => {
    const h24 = (h12 % 12) + (meridiem === 'PM' ? 12 : 0);
    return { h12, h24, disabled: !allowed.has(h24) };
  });

  const emit = ({ h12 = hour12, mm = minute, mer = meridiem }) => {
    onChange(from12Hour(h12, mm, mer));
  };

  return (
    <div className="flex items-stretch gap-2">
      <select
        id={id}
        aria-label="Hour"
        className="input flex-1"
        value={hour12}
        disabled={disabled}
        onChange={(event) => emit({ h12: Number(event.target.value) })}
      >
        {hourChoices.map((choice) => (
          <option key={choice.h12} value={choice.h12} disabled={choice.disabled}>
            {choice.h12}
          </option>
        ))}
      </select>

      <select
        aria-label="Minute"
        className="input w-20"
        value={minute}
        disabled={disabled}
        onChange={(event) => emit({ mm: Number(event.target.value) })}
      >
        {MINUTE_OPTIONS.map((option) => (
          <option key={option} value={option}>
            {String(option).padStart(2, '0')}
          </option>
        ))}
      </select>

      <select
        aria-label="AM or PM"
        className="input w-24"
        value={meridiem}
        disabled={disabled}
        onChange={(event) => emit({ mer: event.target.value })}
      >
        {MERIDIEMS.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}
