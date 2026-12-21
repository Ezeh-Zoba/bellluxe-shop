import type { Access, CollectionConfig, Field } from 'payload'
import { invalidateStore } from '../lib/store-cache'

const staff: Access = ({ req }) => req.user?.collection === 'admins'
const gallery: Field = {
  name: 'gallery', type: 'array', fields: [
    { name: 'image', type: 'upload', relationTo: 'media', required: true },
  ],
}

export const Products: CollectionConfig = {
  slug: 'products',
  admin: { group: 'Store', useAsTitle: 'name', defaultColumns: ['name', 'reference', 'price', 'availability', 'featured'] },
  access: {
    read: ({ req }) => req.user?.collection === 'admins' ? true : { availability: { in: ['available', 'archive'] } },
    create: staff, update: staff, delete: staff,
  },
  hooks: {
    afterChange: [({ doc, previousDoc }) => invalidateStore(`product:${doc.slug}`, previousDoc?.slug && `product:${previousDoc.slug}`)],
    afterDelete: [({ doc }) => invalidateStore(`product:${doc.slug}`)],
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'slug', type: 'slug', useAsSlug: 'name' },
    { name: 'reference', type: 'text', admin: { description: 'Verified legacy listing ID or edition label.' } },
    { name: 'sku', type: 'text', unique: true },
    { name: 'price', type: 'number', required: true, min: 0, label: 'Price (USD)' },
    { name: 'previousPrice', type: 'number', min: 0, label: 'Previous price (USD)' },
    { name: 'availability', type: 'select', options: ['available', 'archive', 'hidden'], defaultValue: 'hidden', required: true },
    { name: 'categories', type: 'select', hasMany: true, options: ['Shirts', 'Tees', 'Casual', 'Accessories'] },
    { name: 'collection', type: 'relationship', relationTo: 'edits' },
    { name: 'description', type: 'textarea' },
    { name: 'fit', type: 'text' },
    { name: 'fabric', type: 'text' },
    { name: 'stock', type: 'number', min: 0, admin: { description: 'Leave blank if stock quantity has not been verified.' } },
    { name: 'sourceUrl', type: 'text', label: 'Original store product URL' },
    gallery,
    { name: 'variants', type: 'array', fields: [
      { name: 'color', type: 'text' },
      { name: 'sku', type: 'text' },
      { name: 'sourceUrl', type: 'text' },
      gallery,
      { name: 'sizes', type: 'array', fields: [
        { name: 'label', type: 'text', required: true },
        { name: 'stock', type: 'number', min: 0 },
        { name: 'sku', type: 'text' },
      ] },
    ] },
    { name: 'newArrival', type: 'checkbox' },
    { name: 'featured', type: 'checkbox' },
    { name: 'releaseDate', type: 'date' },
    { name: 'tags', type: 'relationship', relationTo: 'tags', hasMany: true },
  ],
}

export const Edits: CollectionConfig = {
  slug: 'edits',
  labels: { singular: 'Collection / campaign', plural: 'Collections & campaigns' },
  admin: { group: 'Store', useAsTitle: 'title' },
  access: { read: () => true, create: staff, update: staff, delete: staff },
  hooks: {
    afterChange: [({ doc, previousDoc }) => invalidateStore(`edit:${doc.slug}`, previousDoc?.slug && `edit:${previousDoc.slug}`)],
    afterDelete: [({ doc }) => invalidateStore(`edit:${doc.slug}`)],
  },
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'slug', type: 'slug', useAsSlug: 'title' },
    { name: 'eyebrow', type: 'text' },
    { name: 'description', type: 'textarea' },
    { name: 'image', type: 'upload', relationTo: 'media' },
    { name: 'hero', type: 'checkbox' },
  ],
}
