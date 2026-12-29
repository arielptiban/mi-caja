import React, { useState, useEffect } from 'react';
import { Wallet } from 'lucide-react';

export default function BancoLogo({ banco, size = 'md' }) {
    const [imgError, setImgError] = useState(false);

    useEffect(() => {
        setImgError(false);
    }, [banco?.logo_url]);

    const dim = size === 'sm' ? 'w-7 h-7 text-[10px]' : 'w-10 h-10 text-xs';

    if (banco?.logo_url && !imgError) {
        return (
            <img
                src={banco.logo_url}
                alt={banco.nombre || 'Banco'}
                onError={() => setImgError(true)}
                className={`${dim} rounded-full object-contain bg-white border border-black/10 p-0.5 shrink-0`}
            />
        );
    }

    if (banco?.codigo) {
        return (
            <div
                style={{ backgroundColor: banco.color_hex || '#0D0D0D' }}
                className={`${dim} rounded-full text-white font-bold flex items-center justify-center shrink-0`}
            >
                {banco.codigo.slice(0, 3).toUpperCase()}
            </div>
        );
    }

    return (
        <div className={`${dim} rounded-full bg-[#0D0D0D] text-white flex items-center justify-center shrink-0`}>
            <Wallet size={size === 'sm' ? 13 : 16} />
        </div>
    );
}