import { Switch as SwitchRoot, SwitchThumb } from '@ui-sdk/react/switch'

export function Switch({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}) {
  return (
    <SwitchRoot
      className="switch"
      aria-label={label}
      checked={checked}
      onCheckedChange={onChange}
      disabled={disabled}
    >
      <SwitchThumb />
    </SwitchRoot>
  )
}
