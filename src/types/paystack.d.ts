interface PaystackTransactionResult {
  reference?: string;
}

interface PaystackInlineCallbacks {
  onSuccess?: (transaction?: PaystackTransactionResult) => void | Promise<void>;
  onCancel?: () => void;
  onError?: (error?: Error) => void;
}

interface PaystackInlineInstance {
  resumeTransaction(
    accessCode: string,
    callbacks?: PaystackInlineCallbacks,
  ): void;
}

interface Window {
  PaystackPop?: new () => PaystackInlineInstance;
}
