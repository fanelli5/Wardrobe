import { createContext, useContext } from 'react';

export interface AddItemApi { open: (slotId?: string) => void }
export const AddItemContext = createContext<AddItemApi>({ open: () => {} });
export const useAddItem = () => useContext(AddItemContext);
