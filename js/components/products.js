// BoliFlow POS — Products Catalog (Migrated)
// Uses BoliDesign System components.

import { store } from '../store.js';
import { formatCurrency } from '../utils/formatters.js';
import { bus, EVENTS } from '../../src/core/events.js';
import { BoliButton } from '../../src/ui/button.js';
import { BoliTable, BoliTableRow } from '../../src/ui/table.js';
import { BoliInput, BoliSelect, BoliTextarea } from '../../src/ui/input.js';
import { BoliBadge } from '../../src/ui/badge.js';
import { openBoliModal, closeBoliModal } from '../../src/ui/modal.js';

const PRESET_IMAGES = [
  'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1530610476181-d83430b64dcd?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1623334044303-241021148842?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1562376552-0d160a2f238d?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1485808191679-5f86510681a2?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1517701604599-bb29b565090c?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=600&q=80'
];

export function renderProductsComponent(container) {
  const products = store.products;
  const categories = store.categories;
  const symbol = store.settings.currencySymbol || '$';

  const columns = [
    { key: 'product', label: 'Product' },
    { key: 'category', label: 'Category' },
    { key: 'price', label: 'Price / Unit' },
    { key: 'status', label: 'Status' },
    { key: 'actions', label: 'Actions', align: 'right' }
  ];

  const renderRow = (product) => {
    const category = categories.find(c => c.id === product.categoryId) || { name: 'Uncategorized' };
    return BoliTableRow({
      cells: [
        { html: `
          <div class="flex items-center gap-3">
            <img src="${product.image}" alt="${product.name}" class="w-12 h-12 rounded-xl object-cover border border-slate-200"
              onerror="this.src='${PRESET_IMAGES[0]}'" />
            <div>
              <div class="font-bold text-slate-900 text-sm">${product.name}</div>
              <div class="text-xs text-slate-400 max-w-xs truncate">${product.description || 'No description'}</div>
            </div>
          </div>
        `},
        { html: `<span class="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">${category.name}</span>` },
        { html: `
          <span class="font-extrabold text-orange-600 text-sm">${formatCurrency(product.price, symbol)}</span>
          <span class="text-[11px] text-slate-400 font-normal">/ ${product.unit || '1 pc'}</span>
        `},
        { html: BoliBadge({ 
          label: product.active ? 'Active' : 'Inactive', 
          variant: product.active ? 'success' : 'neutral',
          icon: product.active ? '●' : ''
        })},
        { align: 'right', html: `
          <div class="flex items-center justify-end gap-2">
            <button data-edit-product-id="${product.id}" class="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition">Edit</button>
            <button data-delete-product-id="${product.id}" class="px-3 py-1.5 rounded-xl border border-red-200 bg-red-50/50 hover:bg-red-100 text-red-600 text-xs font-semibold transition">Delete</button>
          </div>
        `}
      ]
    });
  };

  container.innerHTML = `
    <div class="p-8 flex-1 overflow-y-auto bg-slate-50/50">
      <div class="flex items-center justify-between mb-6">
        <div>
          <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Products Catalog</h1>
          <p class="text-slate-400 text-sm mt-0.5">Manage menu items, prices, and descriptions</p>
        </div>
        ${BoliButton({ id: 'add-product-btn', label: 'Add New Product', variant: 'primary', icon: '+' })}
      </div>

      ${BoliTable({ 
        id: 'products-table',
        columns, 
        rows: products, 
        renderRow,
        emptyMessage: 'No products yet. Add your first product!',
        emptyIcon: '📦'
      })}
    </div>
  `;

  document.getElementById('add-product-btn')?.addEventListener('click', () => {
    openProductModal();
  });

  container.querySelectorAll('[data-edit-product-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const productId = btn.getAttribute('data-edit-product-id');
      const product = store.products.find(p => p.id === productId);
      if (product) openProductModal(product);
    });
  });

  container.querySelectorAll('[data-delete-product-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const productId = btn.getAttribute('data-delete-product-id');
      if (confirm('Are you sure you want to delete this product?')) {
        store.deleteProduct(productId);
        bus.emit(EVENTS.PRODUCT_DELETED, { productId });
        renderProductsComponent(container);
      }
    });
  });
}

function openProductModal(productToEdit = null) {
  const categories = store.categories;
  const isEditing = !!productToEdit;
  let selectedImage = productToEdit ? productToEdit.image : PRESET_IMAGES[0];

  const categoryOptions = categories.map(c => ({ value: c.id, label: c.name }));

  const content = `
    <form id="product-form" class="space-y-4">
      ${BoliInput({ id: 'prod-name-input', label: 'Product Name', placeholder: 'e.g. Chocolate Croissant', value: productToEdit?.name || '', required: true })}
      
      <div class="grid grid-cols-2 gap-3">
        ${BoliSelect({ id: 'prod-category-select', label: 'Category', options: categoryOptions, selectedValue: productToEdit?.categoryId || '' })}
        ${BoliInput({ id: 'prod-price-input', label: 'Price', type: 'number', placeholder: '12.98', value: productToEdit?.price || '' })}
      </div>

      <div class="grid grid-cols-2 gap-3">
        ${BoliInput({ id: 'prod-unit-input', label: 'Unit / Serving', placeholder: 'e.g. 3 pcs, 1 cup', value: productToEdit?.unit || '1 pc' })}
        <div class="flex items-center pt-5">
          <label class="flex items-center gap-2 cursor-pointer select-none">
            <input id="prod-signature-checkbox" type="checkbox" ${productToEdit?.isSignature ? 'checked' : ''} class="w-5 h-5 rounded text-orange-500 focus:ring-orange-500" />
            <span class="text-xs font-bold text-slate-700">✨ Signature Item</span>
          </label>
        </div>
      </div>

      ${BoliTextarea({ id: 'prod-desc-input', label: 'Description', placeholder: 'Short description of the food or beverage...', value: productToEdit?.description || '' })}

      <div>
        <label class="block text-xs font-bold text-slate-700 uppercase mb-2">Select Product Image</label>
        <div class="grid grid-cols-4 gap-2 mb-2">
          ${PRESET_IMAGES.map(img => `
            <img 
              src="${img}" 
              data-preset-img="${img}"
              class="preset-img-thumb h-16 w-full rounded-xl object-cover cursor-pointer border-2 hover:opacity-90 transition ${img === selectedImage ? 'border-orange-500 ring-2 ring-orange-500/20' : 'border-transparent'}"
            />
          `).join('')}
        </div>
        ${BoliInput({ id: 'prod-img-input', label: '', placeholder: 'Or enter custom image URL...', value: selectedImage })}
      </div>
    </form>
  `;

  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'cancel-prod-modal', label: 'Cancel', variant: 'secondary' })}
      ${BoliButton({ id: 'submit-prod-modal', label: isEditing ? 'Save Changes' : 'Create Product', variant: 'primary', className: 'flex-1' })}
    </div>
  `;

  openBoliModalWithFooter({
    id: 'product-modal',
    title: isEditing ? 'Edit Product' : 'Add New Product',
    content,
    footer,
    size: 'md'
  });

  // Image selection
  setTimeout(() => {
    document.querySelectorAll('.preset-img-thumb').forEach(imgEl => {
      imgEl.addEventListener('click', () => {
        selectedImage = imgEl.getAttribute('data-preset-img');
        const input = document.getElementById('prod-img-input');
        if (input) input.value = selectedImage;
        document.querySelectorAll('.preset-img-thumb').forEach(el => el.classList.remove('border-orange-500', 'ring-2', 'ring-orange-500/20'));
        imgEl.classList.add('border-orange-500', 'ring-2', 'ring-orange-500/20');
      });
    });

    document.getElementById('cancel-prod-modal')?.addEventListener('click', closeBoliModal);
    document.getElementById('submit-prod-modal')?.addEventListener('click', () => {
      const name = document.getElementById('prod-name-input').value;
      const categoryId = document.getElementById('prod-category-select').value;
      const price = parseFloat(document.getElementById('prod-price-input').value) || 0;
      const unit = document.getElementById('prod-unit-input').value;
      const isSignature = document.getElementById('prod-signature-checkbox').checked;
      const description = document.getElementById('prod-desc-input').value;
      const image = document.getElementById('prod-img-input').value || PRESET_IMAGES[0];

      if (isEditing) {
        store.updateProduct(productToEdit.id, { name, categoryId, price, unit, isSignature, description, image });
        bus.emit(EVENTS.PRODUCT_UPDATED, { productId: productToEdit.id });
      } else {
        store.addProduct({ name, categoryId, price, unit, isSignature, description, image });
        bus.emit(EVENTS.PRODUCT_ADDED, { name });
      }

      closeBoliModal();
      const mainContent = document.getElementById('main-content');
      if (mainContent) renderProductsComponent(mainContent);
    });
  }, 0);
}
