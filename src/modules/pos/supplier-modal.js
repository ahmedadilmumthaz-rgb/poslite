// BoliFlow POS — Supplier / Vendor Modal
// Create and manage wholesale suppliers and ingredient vendors

import { store } from '../../../js/store.js';
import { openBoliModalWithFooter, closeBoliModal } from '../../ui/modal.js';
import { BoliInput, BoliTextarea } from '../../ui/input.js';
import { BoliButton } from '../../ui/button.js';
import { toast } from '../../../js/toast.js';

export function openSupplierModal(supplierToEdit = null, onSave = null) {
  const isEditing = !!supplierToEdit;

  const content = `
    <form id="supplier-form" class="space-y-4">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          ${BoliInput({
            id: 'supp-name',
            name: 'name',
            label: 'Supplier / Vendor Name *',
            placeholder: 'e.g., Artisan Bean Roasters Ltd.',
            value: supplierToEdit?.name || '',
            required: true
          })}
        </div>
        <div>
          ${BoliInput({
            id: 'supp-contact',
            name: 'contactPerson',
            label: 'Contact Person',
            placeholder: 'e.g., Sarah Jenkins',
            value: supplierToEdit?.contactPerson || ''
          })}
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          ${BoliInput({
            id: 'supp-phone',
            name: 'phone',
            type: 'tel',
            label: 'Phone Number',
            placeholder: 'e.g., +1 (555) 234-5678',
            value: supplierToEdit?.phone || ''
          })}
        </div>
        <div>
          ${BoliInput({
            id: 'supp-email',
            name: 'email',
            type: 'email',
            label: 'Email Address',
            placeholder: 'e.g., orders@artisanbeans.com',
            value: supplierToEdit?.email || ''
          })}
        </div>
      </div>

      <div>
        ${BoliInput({
          id: 'supp-address',
          name: 'address',
          label: 'Physical / Warehouse Address',
          placeholder: 'e.g., 450 Industrial Parkway, Suite 12',
          value: supplierToEdit?.address || ''
        })}
      </div>

      <div>
        ${BoliTextarea({
          id: 'supp-notes',
          name: 'notes',
          label: 'Vendor Notes & Terms',
          placeholder: 'Payment terms: Net 30, weekly Tuesday morning deliveries...',
          value: supplierToEdit?.notes || '',
          rows: 3
        })}
      </div>
    </form>
  `;

  const footer = `
    <div class="flex items-center justify-end gap-2">
      ${BoliButton({
        id: 'cancel-supplier-btn',
        label: 'Cancel',
        variant: 'secondary'
      })}
      ${BoliButton({
        id: 'save-supplier-btn',
        label: isEditing ? 'Save Changes' : 'Add Supplier',
        variant: 'primary',
        icon: isEditing ? '💾' : '➕'
      })}
    </div>
  `;

  openBoliModalWithFooter({
    id: 'supplier-modal',
    title: isEditing ? '✏️ Edit Supplier' : '🚚 Add New Supplier',
    content,
    footer,
    size: 'md'
  });

  document.getElementById('cancel-supplier-btn')?.addEventListener('click', () => {
    closeBoliModal();
  });

  document.getElementById('save-supplier-btn')?.addEventListener('click', async () => {
    const nameInput = document.getElementById('supp-name');
    const name = nameInput?.value?.trim();

    if (!name) {
      toast.error('Supplier name is required');
      nameInput?.focus();
      return;
    }

    const data = {
      name,
      contactPerson: document.getElementById('supp-contact')?.value?.trim() || '',
      phone: document.getElementById('supp-phone')?.value?.trim() || '',
      email: document.getElementById('supp-email')?.value?.trim() || '',
      address: document.getElementById('supp-address')?.value?.trim() || '',
      notes: document.getElementById('supp-notes')?.value?.trim() || '',
    };

    try {
      if (isEditing) {
        await store.updateSupplier(supplierToEdit.id, data);
        toast.success(`Updated supplier "${name}"`);
      } else {
        await store.addSupplier(data);
        toast.success(`Added supplier "${name}"`);
      }
      closeBoliModal();
      if (typeof onSave === 'function') {
        onSave();
      }
    } catch (err) {
      console.error('[SupplierModal] Save error:', err);
      toast.error('Failed to save supplier');
    }
  });
}
