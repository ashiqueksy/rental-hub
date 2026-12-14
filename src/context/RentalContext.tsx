import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { createSeedData } from '../data/seedData';
import type {
  Booking,
  BusinessSettings,
  Customer,
  EquipmentItem,
  MaintenanceTicket,
  MediaAsset,
  MediaKind,
  PaymentMethod,
  PaymentReceipt,
  RentalBundle,
} from '../types/rental';
import {
  calculateDepositSettlement,
  deriveEquipmentStatus,
  derivePaymentStatus,
  generateInvoiceNumber,
  getEffectiveBookingFinancials,
  getTodayIso,
} from '../utils/rentalLogic';

const LOCAL_STORAGE_KEY = 'gearvault_demo_workspace_v1';

interface LocalWorkspaceState {
  equipment: EquipmentItem[];
  bundles: RentalBundle[];
  customers: Customer[];
  bookings: Booking[];
  payments?: PaymentReceipt[];
  media?: MediaAsset[];
  maintenance: MaintenanceTicket[];
  settings: BusinessSettings;
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function tsToIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function loadDemoWorkspace(): LocalWorkspaceState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalWorkspaceState;
      if (parsed && Array.isArray(parsed.equipment) && parsed.settings) {
        return parsed;
      }
    }
  } catch {
    // Fallback to fresh seed
  }
  return createSeedData('demo_owner');
}

interface ReturnInspectionPayload {
  lateFee: number;
  damageFee: number;
  extraPaymentCollected: number;
  accessoriesChecked: boolean;
  returnNotes: string;
}

export interface ExtendBookingPayload {
  endDate: string;
  rentalDays: number;
  rentalSubtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  deliveryAddress: string;
}

interface RentalContextValue {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  isCloudMode: boolean;
  isLoggedOut: boolean;
  loadingCloud: boolean;
  equipment: EquipmentItem[];
  bundles: RentalBundle[];
  customers: Customer[];
  bookings: Booking[];
  payments: PaymentReceipt[];
  mediaMap: Record<string, string>;
  maintenance: MaintenanceTicket[];
  settings: BusinessSettings;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  enterDemoMode: () => void;
  seedCloudWorkspace: () => Promise<void>;
  resetDemoData: () => void;
  uploadMedia: (kind: MediaKind, dataUrl: string) => Promise<string>;
  deleteMedia: (mediaId: string) => Promise<void>;
  addEquipment: (item: Omit<EquipmentItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'totalRentals'>) => Promise<void>;
  updateEquipment: (id: string, patch: Partial<EquipmentItem>) => Promise<void>;
  deleteEquipment: (id: string) => Promise<void>;
  addBundle: (bundle: Omit<RentalBundle, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  deleteBundle: (id: string) => Promise<void>;
  addCustomer: (customer: Omit<Customer, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<Customer>;
  updateCustomer: (id: string, patch: Partial<Customer>) => Promise<void>;
  deleteCustomer: (id: string) => Promise<void>;
  createBooking: (
    booking: Omit<Booking, 'id' | 'ownerId' | 'invoiceNumber' | 'createdAt' | 'updatedAt'>,
  ) => Promise<Booking>;
  extendBooking: (id: string, payload: ExtendBookingPayload) => Promise<void>;
  handoverBooking: (
    id: string,
    payload: { accessoriesChecked: boolean; idVerifiedAtHandover: boolean; depositCollected: boolean },
  ) => Promise<void>;
  returnBooking: (id: string, payload: ReturnInspectionPayload) => Promise<void>;
  recordPayment: (
    id: string,
    amount: number,
    method: PaymentMethod,
    markDepositHeld?: boolean,
    note?: string,
  ) => Promise<void>;
  cancelBooking: (id: string, reason: string) => Promise<void>;
  addMaintenanceTicket: (
    ticket: Omit<MaintenanceTicket, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'resolvedDate'>,
  ) => Promise<void>;
  resolveMaintenanceTicket: (id: string, finalCost?: number) => Promise<void>;
  saveSettings: (patch: Partial<BusinessSettings>) => Promise<void>;
}

const RentalContext = createContext<RentalContextValue | null>(null);

export function RentalProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [hasCloudSettingsDoc, setHasCloudSettingsDoc] = useState(false);
  const [isLoggedOut, setIsLoggedOut] = useState<boolean>(() => {
    try {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        if (params.get('autostart') === '1') return false;
      }
      return sessionStorage.getItem('gearvault_logged_out') === '1';
    } catch {
      return false;
    }
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const initialDemo = useMemo(() => loadDemoWorkspace(), []);
  const [equipment, setEquipment] = useState<EquipmentItem[]>(initialDemo.equipment);
  const [bundles, setBundles] = useState<RentalBundle[]>(initialDemo.bundles);
  const [customers, setCustomers] = useState<Customer[]>(initialDemo.customers);
  const [bookings, setBookings] = useState<Booking[]>(initialDemo.bookings);
  const [payments, setPayments] = useState<PaymentReceipt[]>(initialDemo.payments ?? []);
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>(initialDemo.media ?? []);
  const [maintenance, setMaintenance] = useState<MaintenanceTicket[]>(initialDemo.maintenance);
  const [settings, setSettings] = useState<BusinessSettings>(initialDemo.settings);

  const mediaMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const asset of mediaAssets) {
      map[asset.id] = asset.dataUrl;
    }
    return map;
  }, [mediaAssets]);

  const isCloudMode = Boolean(user);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 3600);
    return () => clearTimeout(t);
  }, [toastMessage]);

  // Persist demo workspace locally when signed out
  useEffect(() => {
    if (!authReady || isCloudMode) return;
    try {
      const payload: LocalWorkspaceState = {
        equipment,
        bundles,
        customers,
        bookings,
        payments,
        media: mediaAssets,
        maintenance,
        settings,
      };
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [authReady, isCloudMode, equipment, bundles, customers, bookings, payments, mediaAssets, maintenance, settings]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        const demo = loadDemoWorkspace();
        setEquipment(demo.equipment);
        setBundles(demo.bundles);
        setCustomers(demo.customers);
        setBookings(demo.bookings);
        setPayments(demo.payments ?? []);
        setMediaAssets(demo.media ?? []);
        setMaintenance(demo.maintenance);
        setSettings(demo.settings);
      }
    });
    return () => unsub();
  }, []);

  // Subscribe to Firestore collections strictly when authenticated
  useEffect(() => {
    if (!authReady || !user) return;
    setLoadingCloud(true);
    const uid = user.uid;

    const eqQ = query(collection(db, 'equipment'), where('ownerId', '==', uid));
    const bndQ = query(collection(db, 'bundles'), where('ownerId', '==', uid));
    const custQ = query(collection(db, 'customers'), where('ownerId', '==', uid));
    const bkQ = query(collection(db, 'bookings'), where('ownerId', '==', uid));
    const payQ = query(collection(db, 'payments'), where('ownerId', '==', uid));
    const medQ = query(collection(db, 'media'), where('ownerId', '==', uid));
    const mtQ = query(collection(db, 'maintenance'), where('ownerId', '==', uid));
    const setRef = doc(db, 'settings', uid);

    let settled = 0;
    const markSettled = () => {
      settled += 1;
      if (settled >= 8) setLoadingCloud(false);
    };

    const unsubEq = onSnapshot(
      eqQ,
      (snap) => {
        setEquipment(
          snap.docs.map((d) => {
            const raw = d.data();
            return {
              ...(raw as Omit<EquipmentItem, 'id' | 'createdAt' | 'updatedAt'>),
              id: d.id,
              createdAt: tsToIso(raw.createdAt),
              updatedAt: tsToIso(raw.updatedAt),
            };
          }),
        );
        markSettled();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'equipment'),
    );

    const unsubBnd = onSnapshot(
      bndQ,
      (snap) => {
        setBundles(
          snap.docs.map((d) => {
            const raw = d.data();
            return {
              ...(raw as Omit<RentalBundle, 'id' | 'createdAt' | 'updatedAt'>),
              id: d.id,
              createdAt: tsToIso(raw.createdAt),
              updatedAt: tsToIso(raw.updatedAt),
            };
          }),
        );
        markSettled();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'bundles'),
    );

    const unsubCust = onSnapshot(
      custQ,
      (snap) => {
        setCustomers(
          snap.docs.map((d) => {
            const raw = d.data();
            return {
              ...(raw as Omit<Customer, 'id' | 'createdAt' | 'updatedAt'>),
              id: d.id,
              createdAt: tsToIso(raw.createdAt),
              updatedAt: tsToIso(raw.updatedAt),
            };
          }),
        );
        markSettled();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'customers'),
    );

    const unsubBk = onSnapshot(
      bkQ,
      (snap) => {
        setBookings(
          snap.docs
            .map((d) => {
              const raw = d.data();
              return {
                ...(raw as Omit<Booking, 'id' | 'createdAt' | 'updatedAt'>),
                id: d.id,
                createdAt: tsToIso(raw.createdAt),
                updatedAt: tsToIso(raw.updatedAt),
              };
            })
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        );
        markSettled();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'bookings'),
    );

    const unsubPay = onSnapshot(
      payQ,
      (snap) => {
        setPayments(
          snap.docs
            .map((d) => {
              const raw = d.data();
              return {
                ...(raw as Omit<PaymentReceipt, 'id' | 'createdAt'>),
                id: d.id,
                createdAt: tsToIso(raw.createdAt),
              };
            })
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        );
        markSettled();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'payments'),
    );

    const unsubMed = onSnapshot(
      medQ,
      (snap) => {
        setMediaAssets(
          snap.docs.map((d) => {
            const raw = d.data();
            return {
              ...(raw as Omit<MediaAsset, 'id' | 'createdAt'>),
              id: d.id,
              createdAt: tsToIso(raw.createdAt),
            };
          }),
        );
        markSettled();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'media'),
    );

    const unsubMt = onSnapshot(
      mtQ,
      (snap) => {
        setMaintenance(
          snap.docs.map((d) => {
            const raw = d.data();
            return {
              ...(raw as Omit<MaintenanceTicket, 'id' | 'createdAt' | 'updatedAt'>),
              id: d.id,
              createdAt: tsToIso(raw.createdAt),
              updatedAt: tsToIso(raw.updatedAt),
            };
          }),
        );
        markSettled();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'maintenance'),
    );

    const unsubSet = onSnapshot(
      setRef,
      (snap) => {
        if (snap.exists()) {
          setHasCloudSettingsDoc(true);
          const raw = snap.data();
          setSettings({
            ...(raw as Omit<BusinessSettings, 'createdAt' | 'updatedAt'>),
            createdAt: tsToIso(raw.createdAt),
            updatedAt: tsToIso(raw.updatedAt),
          });
        } else {
          setHasCloudSettingsDoc(false);
          const defaults = createSeedData(uid).settings;
          defaults.ownerName = user.displayName || defaults.ownerName;
          setSettings(defaults);
        }
        markSettled();
      },
      (err) => handleFirestoreError(err, OperationType.GET, `settings/${uid}`),
    );

    return () => {
      unsubEq();
      unsubBnd();
      unsubCust();
      unsubBk();
      unsubPay();
      unsubMed();
      unsubMt();
      unsubSet();
    };
  }, [authReady, user]);

  const signInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setIsLoggedOut(false);
      try {
        sessionStorage.removeItem('gearvault_logged_out');
      } catch {
        // Ignore storage restrictions
      }
      showToast('Logged in to Cloud Sync');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled';
      showToast(
        msg.includes('popup-closed')
          ? 'Google sign-in cancelled'
          : 'Could not complete Google sign-in',
      );
    } finally {
      setAuthBusy(false);
    }
  }, [showToast]);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    try {
      if (auth.currentUser) {
        await signOut(auth);
      }
      setIsLoggedOut(true);
      try {
        sessionStorage.setItem('gearvault_logged_out', '1');
      } catch {
        // Ignore storage restrictions
      }
      showToast('Logged out successfully');
    } finally {
      setAuthBusy(false);
    }
  }, [showToast]);

  const enterDemoMode = useCallback(() => {
    setIsLoggedOut(false);
    try {
      sessionStorage.removeItem('gearvault_logged_out');
    } catch {
      // Ignore storage restrictions
    }
    showToast('Entered local demo workspace');
  }, [showToast]);

  const seedCloudWorkspace = useCallback(async () => {
    if (!user) return;
    const uid = user.uid;
    const seed = createSeedData(uid);
    seed.settings.ownerName = user.displayName || seed.settings.ownerName;

    try {
      // Batch 1: Parent entities (equipment, customers, settings) so referential exists() checks pass in Batch 2
      const batch1 = writeBatch(db);
      for (const item of seed.equipment) {
        const { id, ...rest } = item;
        batch1.set(doc(db, 'equipment', `${uid.slice(0, 6)}_${id}`), {
          ...rest,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const cust of seed.customers) {
        const { id, ...rest } = cust;
        batch1.set(doc(db, 'customers', `${uid.slice(0, 6)}_${id}`), {
          ...rest,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      batch1.set(doc(db, 'settings', uid), {
        ...seed.settings,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch1.commit();

      // Batch 2: Dependent entities (bundles, bookings, maintenance)
      const prefix = `${uid.slice(0, 6)}_`;
      const batch2 = writeBatch(db);
      for (const bnd of seed.bundles) {
        const { id, ...rest } = bnd;
        batch2.set(doc(db, 'bundles', `${prefix}${id}`), {
          ...rest,
          ownerId: uid,
          equipmentIds: rest.equipmentIds.map((eqId) => `${prefix}${eqId}`),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const bk of seed.bookings) {
        const { id, ...rest } = bk;
        batch2.set(doc(db, 'bookings', `${prefix}${id}`), {
          ...rest,
          ownerId: uid,
          customerId: `${prefix}${rest.customerId}`,
          equipmentIds: rest.equipmentIds.map((eqId) => `${prefix}${eqId}`),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const mt of seed.maintenance) {
        const { id, ...rest } = mt;
        batch2.set(doc(db, 'maintenance', `${prefix}${id}`), {
          ...rest,
          ownerId: uid,
          equipmentId: `${prefix}${rest.equipmentId}`,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch2.commit();
      showToast('Starter PS5, VR, Projector & Speaker fleet loaded to cloud');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'seedCloudWorkspace');
    }
  }, [user, showToast]);

  const resetDemoData = useCallback(() => {
    const fresh = createSeedData('demo_owner');
    setEquipment(fresh.equipment);
    setBundles(fresh.bundles);
    setCustomers(fresh.customers);
    setBookings(fresh.bookings);
    setPayments([]);
    setMediaAssets([]);
    setMaintenance(fresh.maintenance);
    setSettings(fresh.settings);
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify({ ...fresh, payments: [], media: [] }));
    showToast('Demo workspace restored to starter fleet');
  }, [showToast]);

  const uploadMedia = useCallback(
    async (kind: MediaKind, dataUrl: string): Promise<string> => {
      const id = makeDocId('med');
      const nowIso = new Date().toISOString();
      if (user) {
        try {
          await setDoc(doc(db, 'media', id), {
            ownerId: user.uid,
            kind,
            dataUrl,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `media/${id}`);
        }
      } else {
        setMediaAssets((prev) => [
          { id, ownerId: 'demo_owner', kind, dataUrl, createdAt: nowIso },
          ...prev,
        ]);
      }
      return id;
    },
    [user],
  );

  const deleteMedia = useCallback(
    async (mediaId: string) => {
      if (!mediaId) return;
      if (user) {
        try {
          await deleteDoc(doc(db, 'media', mediaId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `media/${mediaId}`);
        }
      } else {
        setMediaAssets((prev) => prev.filter((m) => m.id !== mediaId));
      }
    },
    [user],
  );

  const addEquipment = useCallback(
    async (item: Omit<EquipmentItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'totalRentals'>) => {
      const id = makeDocId('eq');
      const nowIso = new Date().toISOString();
      const { photoMediaId, ...rest } = item;
      const docPayload = {
        ...rest,
        ...(photoMediaId ? { photoMediaId } : {}),
      };
      if (user) {
        try {
          await setDoc(doc(db, 'equipment', id), {
            ...docPayload,
            ownerId: user.uid,
            totalRentals: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `equipment/${id}`);
        }
      } else {
        setEquipment((prev) => [
          { ...docPayload, id, ownerId: 'demo_owner', totalRentals: 0, createdAt: nowIso, updatedAt: nowIso },
          ...prev,
        ]);
      }
      showToast(`Added ${item.name} (${item.assetTag})`);
    },
    [user, showToast],
  );

  const updateEquipment = useCallback(
    async (id: string, patch: Partial<EquipmentItem>) => {
      const nowIso = new Date().toISOString();
      if (user) {
        try {
          const { id: _id, ownerId: _o, createdAt: _c, ...safePatch } = patch;
          await updateDoc(doc(db, 'equipment', id), {
            ...safePatch,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `equipment/${id}`);
        }
      } else {
        setEquipment((prev) =>
          prev.map((eq) => (eq.id === id ? { ...eq, ...patch, updatedAt: nowIso } : eq)),
        );
      }
    },
    [user],
  );

  const deleteEquipment = useCallback(
    async (id: string) => {
      const blocking = bookings.filter(
        (b) => (b.status === 'active' || b.status === 'reserved') && b.equipmentIds.includes(id),
      );
      if (blocking.length > 0) {
        showToast(`Cannot delete — linked to ${blocking[0].invoiceNumber}`);
        return;
      }
      const target = equipment.find((e) => e.id === id);
      if (user) {
        try {
          await deleteDoc(doc(db, 'equipment', id));
          if (target?.photoMediaId) {
            await deleteDoc(doc(db, 'media', target.photoMediaId)).catch(() => {});
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `equipment/${id}`);
        }
      } else {
        setEquipment((prev) => prev.filter((eq) => eq.id !== id));
        if (target?.photoMediaId) {
          setMediaAssets((prev) => prev.filter((m) => m.id !== target.photoMediaId));
        }
      }
      showToast('Equipment removed from inventory');
    },
    [bookings, equipment, user, showToast],
  );

  const addBundle = useCallback(
    async (bundle: Omit<RentalBundle, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => {
      const id = makeDocId('bnd');
      const nowIso = new Date().toISOString();
      if (user) {
        try {
          await setDoc(doc(db, 'bundles', id), {
            ...bundle,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `bundles/${id}`);
        }
      } else {
        setBundles((prev) => [
          { ...bundle, id, ownerId: 'demo_owner', createdAt: nowIso, updatedAt: nowIso },
          ...prev,
        ]);
      }
      showToast(`Combo package "${bundle.name}" created`);
    },
    [user, showToast],
  );

  const deleteBundle = useCallback(
    async (id: string) => {
      if (user) {
        try {
          await deleteDoc(doc(db, 'bundles', id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `bundles/${id}`);
        }
      } else {
        setBundles((prev) => prev.filter((b) => b.id !== id));
      }
      showToast('Combo package removed');
    },
    [user, showToast],
  );

  const addCustomer = useCallback(
    async (customer: Omit<Customer, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>): Promise<Customer> => {
      const id = makeDocId('cust');
      const nowIso = new Date().toISOString();
      const { kycPhotoMediaId, ...rest } = customer;
      const docPayload = {
        ...rest,
        ...(kycPhotoMediaId ? { kycPhotoMediaId } : {}),
      };
      const created: Customer = {
        ...docPayload,
        id,
        ownerId: user ? user.uid : 'demo_owner',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      if (user) {
        try {
          await setDoc(doc(db, 'customers', id), {
            ...docPayload,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `customers/${id}`);
        }
      } else {
        setCustomers((prev) => [created, ...prev]);
      }
      showToast(`Customer ${customer.name} added`);
      return created;
    },
    [user, showToast],
  );

  const updateCustomer = useCallback(
    async (id: string, patch: Partial<Customer>) => {
      const nowIso = new Date().toISOString();
      if (user) {
        try {
          const { id: _id, ownerId: _o, createdAt: _c, ...safePatch } = patch;
          await updateDoc(doc(db, 'customers', id), {
            ...safePatch,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `customers/${id}`);
        }
      } else {
        setCustomers((prev) =>
          prev.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: nowIso } : c)),
        );
      }
      showToast('Customer record updated');
    },
    [user, showToast],
  );

  const deleteCustomer = useCallback(
    async (id: string) => {
      const blocking = bookings.filter(
        (b) => (b.status === 'active' || b.status === 'reserved') && b.customerId === id,
      );
      if (blocking.length > 0) {
        showToast(`Cannot delete — active booking ${blocking[0].invoiceNumber} exists`);
        return;
      }
      const target = customers.find((c) => c.id === id);
      if (user) {
        try {
          await deleteDoc(doc(db, 'customers', id));
          if (target?.kycPhotoMediaId) {
            await deleteDoc(doc(db, 'media', target.kycPhotoMediaId)).catch(() => {});
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `customers/${id}`);
        }
      } else {
        setCustomers((prev) => prev.filter((c) => c.id !== id));
        if (target?.kycPhotoMediaId) {
          setMediaAssets((prev) => prev.filter((m) => m.id !== target.kycPhotoMediaId));
        }
      }
      showToast('Customer removed');
    },
    [bookings, customers, user, showToast],
  );

  const createBooking = useCallback(
    async (
      bookingInput: Omit<Booking, 'id' | 'ownerId' | 'invoiceNumber' | 'createdAt' | 'updatedAt'>,
    ): Promise<Booking> => {
      const id = makeDocId('bk');
      const nowIso = new Date().toISOString();
      const today = getTodayIso();
      const invoiceNumber = generateInvoiceNumber(bookings.map((b) => b.invoiceNumber));

      const created: Booking = {
        ...bookingInput,
        id,
        ownerId: user ? user.uid : 'demo_owner',
        invoiceNumber,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const nextBookings = [created, ...bookings];

      if (user) {
        try {
          const batch = writeBatch(db);
          batch.set(doc(db, 'bookings', id), {
            ...bookingInput,
            ownerId: user.uid,
            invoiceNumber,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          for (const eqId of bookingInput.equipmentIds) {
            const unit = equipment.find((e) => e.id === eqId);
            if (unit) {
              const derivedStatus = deriveEquipmentStatus(unit, nextBookings, maintenance, today);
              batch.update(doc(db, 'equipment', eqId), {
                status: derivedStatus,
                totalRentals: unit.totalRentals + 1,
                updatedAt: serverTimestamp(),
              });
            }
          }
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `bookings/${id}`);
        }
      } else {
        setBookings(nextBookings);
        setEquipment((prev) =>
          prev.map((eq) =>
            bookingInput.equipmentIds.includes(eq.id)
              ? {
                  ...eq,
                  status: deriveEquipmentStatus(eq, nextBookings, maintenance, today),
                  totalRentals: eq.totalRentals + 1,
                  updatedAt: nowIso,
                }
              : eq,
          ),
        );
      }

      showToast(`Booking ${invoiceNumber} created for ${bookingInput.customerName}`);
      return created;
    },
    [bookings, equipment, maintenance, user, showToast],
  );

  const extendBooking = useCallback(
    async (id: string, payload: ExtendBookingPayload) => {
      const booking = bookings.find((b) => b.id === id);
      if (!booking || booking.status === 'returned' || booking.status === 'cancelled') return;
      const nowIso = new Date().toISOString();
      const today = getTodayIso();
      const paymentStatus = derivePaymentStatus(payload.totalAmount, booking.amountPaid);

      const updatedBooking: Booking = {
        ...booking,
        endDate: payload.endDate,
        rentalDays: payload.rentalDays,
        rentalSubtotal: payload.rentalSubtotal,
        discountAmount: payload.discountAmount,
        taxAmount: payload.taxAmount,
        totalAmount: payload.totalAmount,
        paymentStatus,
        deliveryAddress: payload.deliveryAddress.slice(0, 300),
        updatedAt: nowIso,
      };
      const nextBookings = bookings.map((b) => (b.id === id ? updatedBooking : b));

      if (user) {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'bookings', id), {
            endDate: payload.endDate,
            rentalDays: payload.rentalDays,
            rentalSubtotal: payload.rentalSubtotal,
            discountAmount: payload.discountAmount,
            taxAmount: payload.taxAmount,
            totalAmount: payload.totalAmount,
            paymentStatus,
            deliveryAddress: payload.deliveryAddress.slice(0, 300),
            updatedAt: serverTimestamp(),
          });
          for (const eqId of booking.equipmentIds) {
            const unit = equipment.find((e) => e.id === eqId);
            if (unit) {
              const nextStatus = deriveEquipmentStatus(unit, nextBookings, maintenance, today);
              if (nextStatus !== unit.status) {
                batch.update(doc(db, 'equipment', eqId), {
                  status: nextStatus,
                  updatedAt: serverTimestamp(),
                });
              }
            }
          }
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `bookings/${id}`);
        }
      } else {
        setBookings(nextBookings);
        setEquipment((prev) =>
          prev.map((eq) =>
            booking.equipmentIds.includes(eq.id)
              ? {
                  ...eq,
                  status: deriveEquipmentStatus(eq, nextBookings, maintenance, today),
                  updatedAt: nowIso,
                }
              : eq,
          ),
        );
      }
      showToast(`Extended ${booking.invoiceNumber} to ${payload.endDate}`);
    },
    [bookings, equipment, maintenance, user, showToast],
  );

  const handoverBooking = useCallback(
    async (
      id: string,
      payload: { accessoriesChecked: boolean; idVerifiedAtHandover: boolean; depositCollected: boolean },
    ) => {
      const booking = bookings.find((b) => b.id === id);
      if (!booking) return;
      const nowIso = new Date().toISOString();
      const today = getTodayIso();
      const depositStatus = payload.depositCollected ? 'held' : booking.depositStatus;
      const nextBookings = bookings.map((b) =>
        b.id === id
          ? {
              ...b,
              status: 'active' as const,
              depositStatus,
              accessoriesChecked: payload.accessoriesChecked,
              idVerifiedAtHandover: payload.idVerifiedAtHandover,
              updatedAt: nowIso,
            }
          : b,
      );

      if (user) {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'bookings', id), {
            status: 'active',
            depositStatus,
            accessoriesChecked: payload.accessoriesChecked,
            idVerifiedAtHandover: payload.idVerifiedAtHandover,
            updatedAt: serverTimestamp(),
          });
          for (const eqId of booking.equipmentIds) {
            const unit = equipment.find((e) => e.id === eqId);
            if (unit) {
              batch.update(doc(db, 'equipment', eqId), {
                status: deriveEquipmentStatus(unit, nextBookings, maintenance, today),
                updatedAt: serverTimestamp(),
              });
            }
          }
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `bookings/${id}`);
        }
      } else {
        setBookings(nextBookings);
        setEquipment((prev) =>
          prev.map((eq) =>
            booking.equipmentIds.includes(eq.id)
              ? {
                  ...eq,
                  status: deriveEquipmentStatus(eq, nextBookings, maintenance, today),
                  updatedAt: nowIso,
                }
              : eq,
          ),
        );
      }
      showToast(`Dispatched ${booking.invoiceNumber} — equipment marked Rented`);
    },
    [bookings, equipment, maintenance, user, showToast],
  );

  const returnBooking = useCallback(
    async (id: string, payload: ReturnInspectionPayload) => {
      const booking = bookings.find((b) => b.id === id);
      if (!booking) return;
      const nowIso = new Date().toISOString();
      const today = getTodayIso();

      const extraCharges = Math.max(0, Math.round(payload.lateFee + payload.damageFee));
      const newTotal =
        booking.rentalSubtotal -
        booking.discountAmount +
        booking.deliveryFee +
        booking.taxAmount +
        extraCharges;
      const settlement = calculateDepositSettlement(booking.securityDeposit, extraCharges);
      const newAmountPaid = Math.min(
        newTotal,
        booking.amountPaid +
          Math.max(0, Math.round(payload.extraPaymentCollected)) +
          settlement.deductedFromDeposit,
      );
      const paymentStatus = derivePaymentStatus(newTotal, newAmountPaid);
      const nextBookings = bookings.map((b) =>
        b.id === id
          ? {
              ...b,
              status: 'returned' as const,
              lateFee: Math.max(0, Math.round(payload.lateFee)),
              damageFee: Math.max(0, Math.round(payload.damageFee)),
              totalAmount: newTotal,
              amountPaid: newAmountPaid,
              paymentStatus,
              depositStatus: settlement.depositStatus,
              depositRefunded: settlement.depositRefunded,
              accessoriesChecked: payload.accessoriesChecked,
              returnNotes: payload.returnNotes.slice(0, 500),
              updatedAt: nowIso,
            }
          : b,
      );

      if (user) {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'bookings', id), {
            status: 'returned',
            lateFee: Math.max(0, Math.round(payload.lateFee)),
            damageFee: Math.max(0, Math.round(payload.damageFee)),
            totalAmount: newTotal,
            amountPaid: newAmountPaid,
            paymentStatus,
            depositStatus: settlement.depositStatus,
            depositRefunded: settlement.depositRefunded,
            accessoriesChecked: payload.accessoriesChecked,
            returnNotes: payload.returnNotes.slice(0, 500),
            updatedAt: serverTimestamp(),
          });
          for (const eqId of booking.equipmentIds) {
            const unit = equipment.find((e) => e.id === eqId);
            if (unit) {
              batch.update(doc(db, 'equipment', eqId), {
                status: deriveEquipmentStatus(unit, nextBookings, maintenance, today),
                updatedAt: serverTimestamp(),
              });
            }
          }
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `bookings/${id}`);
        }
      } else {
        setBookings(nextBookings);
        setEquipment((prev) =>
          prev.map((eq) =>
            booking.equipmentIds.includes(eq.id)
              ? {
                  ...eq,
                  status: deriveEquipmentStatus(eq, nextBookings, maintenance, today),
                  updatedAt: nowIso,
                }
              : eq,
          ),
        );
      }
      showToast(`Return completed for ${booking.invoiceNumber} — gear stock updated`);
    },
    [bookings, equipment, maintenance, user, showToast],
  );

  const recordPayment = useCallback(
    async (
      id: string,
      amount: number,
      method: PaymentMethod,
      markDepositHeld: boolean = false,
      note: string = '',
    ) => {
      const booking = bookings.find((b) => b.id === id);
      if (!booking) return;
      const safeAmount = Math.max(0, Math.round(amount));
      if (safeAmount <= 0) return;
      const nowIso = new Date().toISOString();

      // Post-return balance settlement uses append-only /payments ledger so returned bookings stay terminally locked
      if (booking.status === 'returned') {
        const fin = getEffectiveBookingFinancials(booking, payments);
        const capped = Math.min(fin.balance, safeAmount);
        if (capped <= 0) return;
        const payId = makeDocId('pay');
        const safeNote = (note.trim() || `Post-return balance settled (${booking.invoiceNumber})`).slice(0, 200);
        if (user) {
          try {
            await setDoc(doc(db, 'payments', payId), {
              ownerId: user.uid,
              bookingId: id,
              amount: capped,
              method,
              note: safeNote,
              createdAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, `payments/${payId}`);
          }
        } else {
          setPayments((prev) => [
            {
              id: payId,
              ownerId: 'demo_owner',
              bookingId: id,
              amount: capped,
              method,
              note: safeNote,
              createdAt: nowIso,
            },
            ...prev,
          ]);
        }
        showToast(`Post-return settlement recorded on ${booking.invoiceNumber}`);
        return;
      }

      const newAmountPaid = Math.min(booking.totalAmount, booking.amountPaid + safeAmount);
      const paymentStatus = derivePaymentStatus(booking.totalAmount, newAmountPaid);
      const depositStatus =
        markDepositHeld && booking.depositStatus === 'pending' ? 'held' : booking.depositStatus;

      if (user) {
        try {
          await updateDoc(doc(db, 'bookings', id), {
            amountPaid: newAmountPaid,
            paymentMethod: method,
            paymentStatus,
            depositStatus,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `bookings/${id}`);
        }
      } else {
        setBookings((prev) =>
          prev.map((b) =>
            b.id === id
              ? {
                  ...b,
                  amountPaid: newAmountPaid,
                  paymentMethod: method,
                  paymentStatus,
                  depositStatus,
                  updatedAt: nowIso,
                }
              : b,
          ),
        );
      }
      showToast(`Payment recorded on ${booking.invoiceNumber}`);
    },
    [bookings, payments, user, showToast],
  );

  const cancelBooking = useCallback(
    async (id: string, reason: string) => {
      const booking = bookings.find((b) => b.id === id);
      if (!booking) return;
      const nowIso = new Date().toISOString();
      const today = getTodayIso();
      const nextBookings = bookings.map((b) =>
        b.id === id
          ? {
              ...b,
              status: 'cancelled' as const,
              depositStatus: 'refunded' as const,
              depositRefunded: b.depositStatus === 'held' ? b.securityDeposit : 0,
              returnNotes: reason.slice(0, 500),
              updatedAt: nowIso,
            }
          : b,
      );

      if (user) {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'bookings', id), {
            status: 'cancelled',
            depositStatus: 'refunded',
            depositRefunded: booking.depositStatus === 'held' ? booking.securityDeposit : 0,
            returnNotes: reason.slice(0, 500),
            updatedAt: serverTimestamp(),
          });
          for (const eqId of booking.equipmentIds) {
            const unit = equipment.find((e) => e.id === eqId);
            if (unit) {
              batch.update(doc(db, 'equipment', eqId), {
                status: deriveEquipmentStatus(unit, nextBookings, maintenance, today),
                updatedAt: serverTimestamp(),
              });
            }
          }
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `bookings/${id}`);
        }
      } else {
        setBookings(nextBookings);
        setEquipment((prev) =>
          prev.map((eq) =>
            booking.equipmentIds.includes(eq.id)
              ? {
                  ...eq,
                  status: deriveEquipmentStatus(eq, nextBookings, maintenance, today),
                  updatedAt: nowIso,
                }
              : eq,
          ),
        );
      }
      showToast(`Cancelled booking ${booking.invoiceNumber}`);
    },
    [bookings, equipment, maintenance, user, showToast],
  );

  const addMaintenanceTicket = useCallback(
    async (
      ticket: Omit<MaintenanceTicket, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'resolvedDate'>,
    ) => {
      const id = makeDocId('mt');
      const nowIso = new Date().toISOString();
      if (user) {
        try {
          const batch = writeBatch(db);
          batch.set(doc(db, 'maintenance', id), {
            ...ticket,
            ownerId: user.uid,
            resolvedDate: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'equipment', ticket.equipmentId), {
            status: 'maintenance',
            condition: 'needs_service',
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `maintenance/${id}`);
        }
      } else {
        setMaintenance((prev) => [
          { ...ticket, id, ownerId: 'demo_owner', resolvedDate: '', createdAt: nowIso, updatedAt: nowIso },
          ...prev,
        ]);
        setEquipment((prev) =>
          prev.map((eq) =>
            eq.id === ticket.equipmentId
              ? { ...eq, status: 'maintenance', condition: 'needs_service', updatedAt: nowIso }
              : eq,
          ),
        );
      }
      showToast(`Maintenance logged for ${ticket.equipmentName}`);
    },
    [user, showToast],
  );

  const resolveMaintenanceTicket = useCallback(
    async (id: string, finalCost?: number) => {
      const ticket = maintenance.find((m) => m.id === id);
      if (!ticket) return;
      const nowIso = new Date().toISOString();
      const today = getTodayIso();
      const cost = finalCost !== undefined ? Math.max(0, Math.round(finalCost)) : ticket.estimatedCost;
      const nextMaintenance = maintenance.map((m) =>
        m.id === id
          ? { ...m, status: 'resolved' as const, estimatedCost: cost, resolvedDate: today, updatedAt: nowIso }
          : m,
      );
      const unit = equipment.find((e) => e.id === ticket.equipmentId);
      const restoredStatus = unit
        ? deriveEquipmentStatus(unit, bookings, nextMaintenance, today, {
            ignoreUnitMaintenanceFlag: true,
          })
        : 'available';

      if (user) {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'maintenance', id), {
            status: 'resolved',
            estimatedCost: cost,
            resolvedDate: today,
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'equipment', ticket.equipmentId), {
            status: restoredStatus,
            condition: 'good',
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `maintenance/${id}`);
        }
      } else {
        setMaintenance(nextMaintenance);
        setEquipment((prev) =>
          prev.map((eq) =>
            eq.id === ticket.equipmentId
              ? { ...eq, status: restoredStatus, condition: 'good', updatedAt: nowIso }
              : eq,
          ),
        );
      }
      showToast(`Service resolved — ${ticket.equipmentName} status updated`);
    },
    [bookings, equipment, maintenance, user, showToast],
  );

  const saveSettings = useCallback(
    async (patch: Partial<BusinessSettings>) => {
      const nowIso = new Date().toISOString();
      const merged: BusinessSettings = {
        ...settings,
        ...patch,
        ownerId: user ? user.uid : 'demo_owner',
        updatedAt: nowIso,
      };
      if (user) {
        try {
          const { createdAt: _c, updatedAt: _u, ownerId: _o, ...editable } = merged;
          if (hasCloudSettingsDoc) {
            await updateDoc(doc(db, 'settings', user.uid), {
              ...editable,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(doc(db, 'settings', user.uid), {
              ...editable,
              ownerId: user.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `settings/${user.uid}`);
        }
      } else {
        setSettings(merged);
      }
      showToast('Business settings saved');
    },
    [settings, user, hasCloudSettingsDoc, showToast],
  );

  const value: RentalContextValue = {
    user,
    authReady,
    authBusy,
    isCloudMode,
    isLoggedOut,
    loadingCloud,
    equipment,
    bundles,
    customers,
    bookings,
    payments,
    mediaMap,
    maintenance,
    settings,
    toastMessage,
    showToast,
    signInWithGoogle,
    signOutUser,
    enterDemoMode,
    seedCloudWorkspace,
    resetDemoData,
    uploadMedia,
    deleteMedia,
    addEquipment,
    updateEquipment,
    deleteEquipment,
    addBundle,
    deleteBundle,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    createBooking,
    extendBooking,
    handoverBooking,
    returnBooking,
    recordPayment,
    cancelBooking,
    addMaintenanceTicket,
    resolveMaintenanceTicket,
    saveSettings,
  };

  return <RentalContext.Provider value={value}>{children}</RentalContext.Provider>;
}

export function useRental() {
  const ctx = useContext(RentalContext);
  if (!ctx) throw new Error('useRental must be used within RentalProvider');
  return ctx;
}
