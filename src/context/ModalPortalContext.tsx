import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

interface ModalPortalEntry {
  portalId: string;
  content: React.ReactNode;
}

type EntriesListener = (entries: ModalPortalEntry[]) => void;

interface ModalPortalContextValue {
  upsertPortal: (portalId: string, content: React.ReactNode) => void;
  removePortal: (portalId: string) => void;
  subscribe: (listener: EntriesListener) => () => void;
  getEntries: () => ModalPortalEntry[];
}

export interface ModalPortalProviderProps {
  children: React.ReactNode;
}

export interface ModalPortalProps {
  visible: boolean;
  onRequestClose?: () => void;
  children: React.ReactNode;
}

const ModalPortalContext = createContext<ModalPortalContextValue | null>(null);

const styles = StyleSheet.create({
  providerContainer: {
    flex: 1,
  },
  hostContainer: {
    ...StyleSheet.absoluteFillObject,
    elevation: 9999,
    zIndex: 9999,
  },
  portalSlot: {
    ...StyleSheet.absoluteFillObject,
  },
  fallbackContainer: {
    ...StyleSheet.absoluteFillObject,
    elevation: 9999,
    zIndex: 9999,
  },
});

function ModalPortalHost(): React.JSX.Element | null {
  const portalContext = useContext(ModalPortalContext);
  const [entries, setEntries] = useState<ModalPortalEntry[]>(() =>
    portalContext ? portalContext.getEntries() : [],
  );

  useEffect(() => {
    if (!portalContext) {
      return;
    }
    return portalContext.subscribe(nextEntries => {
      setEntries(nextEntries);
    });
  }, [portalContext]);

  if (entries.length === 0) {
    return null;
  }

  return (
    <View style={styles.hostContainer} pointerEvents="box-none">
      {entries.map(entry => (
        <View key={entry.portalId} style={styles.portalSlot} pointerEvents="box-none">
          {entry.content}
        </View>
      ))}
    </View>
  );
}

/**
 * Provides an in-window root overlay host for modals so touch events never cross
 * React Native's native iOS Modal UIViewController boundary.
 */
export function ModalPortalProvider({ children }: ModalPortalProviderProps): React.JSX.Element {
  const entriesRef = useRef<ModalPortalEntry[]>([]);
  const listenersRef = useRef<Set<EntriesListener>>(new Set());

  const notifyListeners = useCallback(() => {
    const snapshot = entriesRef.current;
    listenersRef.current.forEach(listener => listener(snapshot));
  }, []);

  const upsertPortal = useCallback(
    (portalId: string, content: React.ReactNode) => {
      const currentEntries = entriesRef.current;
      const existingIndex = currentEntries.findIndex(entry => entry.portalId === portalId);

      if (existingIndex >= 0) {
        const nextEntries = [...currentEntries];
        nextEntries[existingIndex] = { portalId, content };
        entriesRef.current = nextEntries;
      } else {
        entriesRef.current = [...currentEntries, { portalId, content }];
      }

      notifyListeners();
    },
    [notifyListeners],
  );

  const removePortal = useCallback(
    (portalId: string) => {
      const currentEntries = entriesRef.current;
      if (!currentEntries.some(entry => entry.portalId === portalId)) {
        return;
      }
      entriesRef.current = currentEntries.filter(entry => entry.portalId !== portalId);
      notifyListeners();
    },
    [notifyListeners],
  );

  const subscribe = useCallback((listener: EntriesListener) => {
    listenersRef.current.add(listener);
    if (entriesRef.current.length > 0) {
      listener(entriesRef.current);
    }
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const getEntries = useCallback(() => entriesRef.current, []);

  const contextValue = useMemo(
    () => ({
      upsertPortal,
      removePortal,
      subscribe,
      getEntries,
    }),
    [upsertPortal, removePortal, subscribe, getEntries],
  );

  return (
    <ModalPortalContext.Provider value={contextValue}>
      <View style={styles.providerContainer}>
        {children}
        <ModalPortalHost />
      </View>
    </ModalPortalContext.Provider>
  );
}

export function ModalPortal({
  visible,
  onRequestClose,
  children,
}: ModalPortalProps): React.JSX.Element | null {
  const portalContext = useContext(ModalPortalContext);
  const portalId = useId();
  const onRequestCloseRef = useRef(onRequestClose);

  useEffect(() => {
    onRequestCloseRef.current = onRequestClose;
  }, [onRequestClose]);

  const hasCloseHandler = Boolean(onRequestClose);

  useEffect(() => {
    if (!visible || !hasCloseHandler) {
      return;
    }

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onRequestCloseRef.current?.();
      return true;
    });

    return () => {
      subscription.remove();
    };
  }, [visible, hasCloseHandler]);

  useEffect(() => {
    if (!portalContext) {
      return;
    }

    if (visible) {
      portalContext.upsertPortal(portalId, children);
    } else {
      portalContext.removePortal(portalId);
    }
  }, [portalContext, portalId, visible, children]);

  useEffect(() => {
    if (!portalContext) {
      return;
    }

    return () => {
      portalContext.removePortal(portalId);
    };
  }, [portalContext, portalId]);

  if (!portalContext) {
    if (!visible) {
      return null;
    }
    return (
      <View style={styles.fallbackContainer} pointerEvents="box-none">
        {children}
      </View>
    );
  }

  return null;
}
