"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

export interface ConfirmOpts {
  title?: string;
  yes?: string;
}
interface ModalOpts {
  title: string;
  wide?: boolean;
  /** Extra wide, for two-column forms. */
  xl?: boolean;
  /** Nearly full width, with no built-in header or padding (the content draws its own). */
  huge?: boolean;
}
interface UiInternal {
  modal: { content: ReactNode; opts: ModalOpts } | null;
  conf: {
    msg: ReactNode;
    resolve: (v: boolean) => void;
    opts?: ConfirmOpts;
  } | null;
  answer: (v: boolean) => void;
  toastMsg: string;
}
interface UiState {
  _: UiInternal;
  openModal: (content: ReactNode, opts: ModalOpts) => void;
  closeModal: () => void;
  toast: (msg: string) => void;
  /** Asks first. Defaults to a delete question; `opts` changes the title and button. */
  confirm: (msg: ReactNode, opts?: ConfirmOpts) => Promise<boolean>;
}
const Ctx = createContext<UiState | null>(null);

export function Modal({
  title,
  wide,
  xl,
  huge,
  onClose,
  children,
  z = "z-50",
}: ModalOpts & { onClose: () => void; children: ReactNode; z?: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div
      className={`fixed inset-0 ${z} flex items-end justify-center bg-black/30 sm:items-center sm:p-4`}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`fade max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:rounded-2xl ${huge ? "sm:max-w-[1240px]" : `p-5 ${xl ? "sm:max-w-5xl" : wide ? "sm:max-w-2xl" : "sm:max-w-lg"}`}`}
      >
        {huge ? (
          children
        ) : (
          <>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold">{title}</h2>
              <button
                onClick={onClose}
                aria-label="Close"
                className="h-10 w-10 text-slate-400 hover:text-slate-700"
              >
                ✕
              </button>
            </div>
            {children}
          </>
        )}
      </div>
    </div>
  );
}

export function UiProvider({ children }: { children: ReactNode }) {
  const [modal, setModal] = useState<{
    content: ReactNode;
    opts: ModalOpts;
  } | null>(null);
  const [toastMsg, setToastMsg] = useState("");
  const [conf, setConf] = useState<{
    msg: ReactNode;
    resolve: (v: boolean) => void;
    opts?: ConfirmOpts;
  } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const closeModal = useCallback(() => setModal(null), []);
  const openModal = useCallback(
    (content: ReactNode, opts: ModalOpts) => setModal({ content, opts }),
    [],
  );
  const toast = useCallback((m: string) => {
    setToastMsg(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToastMsg(""), 2000);
  }, []);
  const confirm = useCallback(
    (msg: ReactNode, opts?: ConfirmOpts) =>
      new Promise<boolean>((resolve) => setConf({ msg, resolve, opts })),
    [],
  );
  const answer = (v: boolean) => {
    conf?.resolve(v);
    setConf(null);
  };

  return (
    <Ctx.Provider
      value={{
        openModal,
        closeModal,
        toast,
        confirm,
        _: { modal, conf, answer, toastMsg },
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

/** Renders modals/toasts. Placed inside the data & vault providers so modal content can use them. */
export function UiOutlet() {
  const { closeModal, _ } = useUi();
  const { modal, conf, answer, toastMsg } = _;
  return (
    <>
      {modal && (
        <Modal {...modal.opts} onClose={closeModal}>
          {modal.content}
        </Modal>
      )}
      {conf && (
        <Modal
          title={conf.opts?.title ?? "Confirm delete"}
          onClose={() => answer(false)}
          z="z-[60]"
        >
          <div className="text-sm text-slate-600">
            {conf.msg}
            {conf.opts ? "" : " This can't be undone."}
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              className="min-h-[40px] rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-100"
              onClick={() => answer(false)}
            >
              Cancel
            </button>
            <button
              className={`min-h-[40px] rounded-lg px-3 text-sm font-medium text-white ${conf.opts ? "bg-pink-600 hover:bg-pink-700" : "bg-red-600 hover:bg-red-700"}`}
              onClick={() => answer(true)}
            >
              {conf.opts?.yes ?? "Yes, delete"}
            </button>
          </div>
        </Modal>
      )}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-[80] -translate-x-1/2 rounded-lg bg-pink-600 px-4 py-2 text-sm text-white shadow-lg shadow-pink-200"
        >
          {toastMsg}
        </div>
      )}
    </>
  );
}

export function useUi() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useUi must be used inside <UiProvider>");
  return c;
}
