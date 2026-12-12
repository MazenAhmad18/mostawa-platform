'use client';
import React from 'react';
import NextLink from 'next/link';
import { usePathname } from 'next/navigation';

export function Link({ to, children, className, onClick, ...rest }: any) {
    return <NextLink href={to} className={className} onClick={onClick} {...rest}>{children}</NextLink>;
}

export function NavLink({ to, end, children, className, ...rest }: any) {
    const path = usePathname() || '/';
    const target = to === '/' ? '/' : String(to).replace(/\/$/, '');
    const active = end ? path === target : path === target || path.startsWith(target + '/');
    const cls = [className, active ? 'is-active' : ''].filter(Boolean).join(' ');
    return <NextLink href={to} className={cls || undefined} aria-current={active ? 'page' : undefined} {...rest}>{children}</NextLink>;
}
