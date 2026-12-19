import { createContext, useContext, type Dispatch, type SetStateAction } from 'react';

export interface AssistantContextValue {
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
  toggle: () => void;
}

export const AssistantContext = createContext<AssistantContextValue | null>(null);

export const useAssistantContext = () => useContext(AssistantContext);
