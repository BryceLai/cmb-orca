import { useState } from 'react'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { AddWslHostDialogBody } from '../wsl/AddWslHostDialogBody'

export type AddRemoteHostMode = 'wsl'

export type AddRemoteHostDialogProps = {
  mode: AddRemoteHostMode | null
  onOpenChange: (mode: AddRemoteHostMode | null) => void
  wslDistro?: string
}

export function AddRemoteHostDialog({
  mode,
  onOpenChange,
  wslDistro
}: AddRemoteHostDialogProps): React.JSX.Element {
  const [adding, setAdding] = useState(false)
  const close = (): void => onOpenChange(null)
  return (
    <Dialog
      open={mode !== null}
      onOpenChange={(open) => {
        if (!open && !adding) {
          close()
        }
      }}
    >
      <DialogContent scrollable className="sm:max-w-xl">
        <AddWslHostDialogBody
          key={wslDistro}
          initialDistro={wslDistro}
          adding={adding}
          onAddingChange={setAdding}
          onAdded={close}
          onCancel={close}
        />
      </DialogContent>
    </Dialog>
  )
}
