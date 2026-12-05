import {
  initializeNativeAccount,
  prepareNativeAccounts,
  type AccountDirectoryEntry as Entry
} from './ai-vault-account-publication'
import { useAppStore } from '../../../../store/index'
import type { AccountBinding } from './ai-vault-account-binding'
import { NativeAccountInputs } from './ai-vault-native-account-index'

type Directory = {
  entries: Map<string, Entry>
  inputs: NativeAccountInputs
  unwatchSettings: () => void
}
let directory: Directory | undefined

function watchDirectory(): Directory {
  const owner: Directory = {
    entries: new Map(),
    inputs: new NativeAccountInputs(useAppStore.getState().settings),
    unwatchSettings: useAppStore.subscribe((state) => {
      const previous = owner.inputs
      if (
        directory !== owner ||
        (previous.settings?.claudeManagedAccounts === state.settings?.claudeManagedAccounts &&
          previous.settings?.codexManagedAccounts === state.settings?.codexManagedAccounts)
      ) {
        return
      }
      owner.inputs = new NativeAccountInputs(state.settings, previous)
      prepareNativeAccounts(owner.entries.values(), owner.inputs, null, previous).commit()
    })
  }
  return owner
}

export function readSessionAccount(key: string): string | null {
  return directory?.entries.get(key)?.value ?? null
}

export function subscribeSessionAccount(
  key: string,
  binding: AccountBinding,
  listener: () => void
): () => void {
  const owner = (directory ??= watchDirectory())
  let entry = owner.entries.get(key)
  if (!entry) {
    entry = { binding, value: null, listeners: new Set() }
    owner.entries.set(key, entry)
  }
  const held = entry
  const initialize = held.listeners.size === 0
  held.listeners.add(listener)
  if (initialize && binding.kind !== 'opencode') {
    initializeNativeAccount(held, binding, owner.inputs, null)
  }
  let released = false
  return () => {
    if (released) {
      return
    }
    released = true
    held.listeners.delete(listener)
    if (held.listeners.size === 0) {
      held.display = undefined
    }
    queueMicrotask(() => {
      if (directory !== owner || owner.entries.get(key) !== held || held.listeners.size > 0) {
        return
      }
      owner.entries.delete(key)
      if (owner.entries.size === 0) {
        owner.unwatchSettings()
        directory = undefined
      }
    })
  }
}
